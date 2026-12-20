"""Content routes: notebook, calendar, chat, learning, notifications.

These were previously inline in server.py. Behavior is unchanged; endpoints
are moved into this module for maintainability. The shared MongoDB handle,
dependency helpers, Pydantic models, and the ``_push_notification`` helper
are imported from ``server`` at module load time.
"""
from __future__ import annotations
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException

from server import (
    db, now_utc, sanitize,
    get_current_user,
    NotebookIn, NotebookUpdateIn,
    CalendarEventIn, CalendarEventUpdateIn,
    ChatMessageIn,
    _push_notification,
)

router = APIRouter(prefix="/api")


# -------- Notebook (couple shared) --------
@router.get("/notebook")
async def list_notebook(user: dict = Depends(get_current_user)):
    cid = user.get("couple_id")
    if not cid:
        items = []
        async for n in db.notebook_entries.find({"author_id": user["id"]}).sort("created_at", -1):
            items.append(sanitize(n))
        return {"entries": items}
    items = []
    async for n in db.notebook_entries.find({"couple_id": cid}).sort("created_at", -1):
        if n.get("sync_with_partner", True) or n.get("author_id") == user["id"]:
            items.append(sanitize(n))
    return {"entries": items}


@router.post("/notebook")
async def add_notebook(body: NotebookIn, user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "couple_id": user.get("couple_id"),
        "author_id": user["id"],
        "author_name": user["name"],
        "title": body.title,
        "body": body.body,
        "mood": body.mood,
        "sync_with_partner": body.sync_with_partner,
        "created_at": now_utc().isoformat(),
    }
    await db.notebook_entries.insert_one(doc)
    return {"entry": sanitize(doc)}


@router.patch("/notebook/{entry_id}")
async def update_notebook(entry_id: str, body: NotebookUpdateIn, user: dict = Depends(get_current_user)):
    n = await db.notebook_entries.find_one({"id": entry_id})
    if not n or n.get("author_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Not yours to edit")
    update = {k: v for k, v in body.dict().items() if v is not None}
    if update:
        update["updated_at"] = now_utc().isoformat()
        await db.notebook_entries.update_one({"id": entry_id}, {"$set": update})
    n = await db.notebook_entries.find_one({"id": entry_id})
    return {"entry": sanitize(n)}


@router.delete("/notebook/{entry_id}")
async def delete_notebook(entry_id: str, user: dict = Depends(get_current_user)):
    n = await db.notebook_entries.find_one({"id": entry_id})
    if not n or n.get("author_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Not yours to delete")
    await db.notebook_entries.delete_one({"id": entry_id})
    return {"ok": True}


# -------- Calendar (couple shared) --------
@router.get("/calendar")
async def list_calendar(user: dict = Depends(get_current_user)):
    cid = user.get("couple_id")
    items = []
    if cid:
        async for e in db.calendar_events.find({"couple_id": cid}).sort("date", 1):
            if e.get("sync_with_partner", True) or e.get("user_id") == user["id"]:
                items.append(sanitize(e))
    else:
        async for e in db.calendar_events.find({"user_id": user["id"]}).sort("date", 1):
            items.append(sanitize(e))
    return {"events": items}


@router.post("/calendar")
async def add_calendar(body: CalendarEventIn, user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "couple_id": user.get("couple_id"),
        "user_id": user["id"],
        "title": body.title,
        "date": body.date,
        "category": body.category,
        "note": body.note,
        "remind_days_before": body.remind_days_before,
        "reminder_at": body.reminder_at,
        "sync_with_partner": body.sync_with_partner,
        "created_at": now_utc().isoformat(),
    }
    await db.calendar_events.insert_one(doc)
    return {"event": sanitize(doc)}


@router.patch("/calendar/{event_id}")
async def update_calendar(event_id: str, body: CalendarEventUpdateIn, user: dict = Depends(get_current_user)):
    e = await db.calendar_events.find_one({"id": event_id})
    if not e:
        raise HTTPException(status_code=404, detail="Not found")
    if e.get("user_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Only creator can edit")
    update = {k: v for k, v in body.dict().items() if v is not None}
    if update:
        update["updated_at"] = now_utc().isoformat()
        await db.calendar_events.update_one({"id": event_id}, {"$set": update})
    e = await db.calendar_events.find_one({"id": event_id})
    return {"event": sanitize(e)}


@router.delete("/calendar/{event_id}")
async def delete_calendar(event_id: str, user: dict = Depends(get_current_user)):
    e = await db.calendar_events.find_one({"id": event_id})
    if not e:
        raise HTTPException(status_code=404, detail="Not found")
    cid = user.get("couple_id")
    if (e.get("couple_id") and e["couple_id"] != cid) and e.get("user_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Not yours")
    await db.calendar_events.delete_one({"id": event_id})
    return {"ok": True}


# -------- Couple chat --------
@router.get("/chat/messages")
async def list_chat(since: Optional[str] = None, user: dict = Depends(get_current_user)):
    cid = user.get("couple_id")
    if not cid:
        return {"messages": []}
    q: dict = {"couple_id": cid}
    if since:
        q["created_at"] = {"$gt": since}
    items = []
    async for m in db.chat_messages.find(q).sort("created_at", 1).limit(200):
        items.append(sanitize(m))
    return {"messages": items}


@router.post("/chat/messages")
async def send_chat(body: ChatMessageIn, user: dict = Depends(get_current_user)):
    cid = user.get("couple_id")
    if not cid:
        raise HTTPException(status_code=400, detail="Link a partner first")
    if not body.body and not body.media_url:
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    if body.media_url and len(body.media_url) > 2_500_000:
        raise HTTPException(status_code=413, detail="Media too large (max ~1.8MB)")
    doc = {
        "id": str(uuid.uuid4()),
        "couple_id": cid,
        "sender_id": user["id"],
        "sender_name": user["name"],
        "body": body.body[:2000],
        "media_url": body.media_url,
        "media_type": body.media_type,
        "created_at": now_utc().isoformat(),
    }
    await db.chat_messages.insert_one(doc)
    couple = await db.couples.find_one({"id": cid})
    partner_id = couple.get("partner_b_id") if couple and user["id"] == couple.get("partner_a_id") else (couple.get("partner_a_id") if couple else None)
    if partner_id:
        await _push_notification(partner_id, "New message", body.body[:80] or "Media shared", kind="chat", ref_id=doc["id"])
    from routers.realtime import broadcast
    await broadcast(cid, {"type": "chat", "message": sanitize(doc)}, exclude_user=user["id"])
    return {"message": doc}


# -------- Learning hub (users) --------
@router.get("/learning")
async def list_learning(user: dict = Depends(get_current_user)):
    items = []
    async for p in db.learning_playlists.find({"is_active": True}).sort("category", 1):
        items.append(sanitize(p))
    return {"playlists": items}


# -------- Notifications --------
@router.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    items = []
    async for n in db.notifications.find({"user_id": user["id"]}).sort("created_at", -1).limit(50):
        items.append(sanitize(n))
    unread = await db.notifications.count_documents({"user_id": user["id"], "is_read": False})
    return {"notifications": items, "unread": unread}


@router.post("/notifications/read-all")
async def read_all(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "is_read": False}, {"$set": {"is_read": True}})
    return {"ok": True}
