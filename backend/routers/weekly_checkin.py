"""Weekly Check-in: one shared AI reflection per couple per ISO week + a private tip per partner.

Generated lazily the first time either partner opens the app in a new week.
Delivered as: Home card (this endpoint), in-app notification, and a message in each partner's coach chat.

Endpoint:
  GET /api/ai/weekly-checkin
"""
from __future__ import annotations
import uuid
from datetime import timedelta, datetime

from fastapi import APIRouter, Depends
from pymongo.errors import DuplicateKeyError

from server import db, now_utc, get_current_user, logger, _push_notification
from .ai_coach import _ai_config, _models, _make_chat, _extract_json, UserMessage

router = APIRouter(prefix="/api")
_index_ready = False


def _week_key() -> str:
    y, w, _ = now_utc().isocalendar()
    return f"{y}-W{w:02d}"


async def _members(user: dict) -> list:
    members = [user]
    cid = user.get("couple_id")
    if cid:
        couple = await db.couples.find_one({"id": cid}) or {}
        pid = couple.get("partner_b_id") if user["id"] == couple.get("partner_a_id") else couple.get("partner_a_id")
        if pid:
            p = await db.users.find_one({"id": pid})
            if p:
                members.append(p)
    return members


async def _week_summary(members: list, owner: str) -> dict:
    since = (now_utc() - timedelta(days=7)).isoformat()
    ids = [m["id"] for m in members]
    names = {m["id"]: m.get("name", "Partner") for m in members}
    tasks = []
    async for a in db.task_assignments.find({"user_id": {"$in": ids}, "status": "completed", "updated_at": {"$gte": since}}):
        t = await db.love_tasks.find_one({"id": a["task_id"]})
        if t:
            tasks.append(f"{names.get(a['user_id'])} completed '{t['title']}'")
    notes = []
    note_q = {"couple_id": owner} if len(members) > 1 else {"author_id": owner}
    async for n in db.notebook_entries.find({**note_q, "created_at": {"$gte": since}}).sort("created_at", -1).limit(6):
        if n.get("sync_with_partner", True):
            notes.append(f"{n.get('author_name', 'A partner')} wrote ({n.get('mood') or 'no mood'}): {(n.get('title') or '')} {n.get('body', '')[:140]}")
    chats = await db.chat_messages.count_documents({"couple_id": owner, "created_at": {"$gte": since}}) if len(members) > 1 else 0
    return {"tasks": tasks, "notes": notes, "chat_messages": chats}


def _view(doc: dict, user_id: str) -> dict:
    return {
        "id": doc["id"], "week": doc["week"], "reflection": doc["reflection"],
        "my_tip": doc.get("tips", {}).get(user_id, ""), "stats": doc.get("stats", {}), "created_at": doc["created_at"],
    }


async def _generate(user: dict, owner: str, week: str) -> dict | None:
    cfg = await _ai_config()
    if not cfg["is_enabled"] or not cfg["api_key"]:
        return None
    members = await _members(user)
    summary = await _week_summary(members, owner)
    people = "; ".join(f"{m.get('name', 'Partner')} (energy: {m.get('energy_role') or 'unspecified'})" for m in members)
    prompt = (
        f"Write this week's gentle relationship check-in. People: {people}.\n"
        f"Love Tasks completed this week: {summary['tasks'] or 'none'}.\n"
        f"Shared notebook entries this week: {summary['notes'] or 'none'}.\n"
        f"Private chat messages exchanged: {summary['chat_messages']}.\n"
        "Write a warm shared reflection (70-110 words) celebrating what went well, noticing patterns kindly, "
        "and suggesting one small focus for next week. If there was little activity, be encouraging, never guilt-tripping. "
        "Then write one private, practical tip (max 40 words) for each person, addressed to them by name. "
        'Return ONLY valid JSON: {"reflection":"...","tips":[{"name":"<exact name>","tip":"..."}]}'
    )
    system = cfg["system_prompt"]
    data = None
    for model in _models(cfg):
        try:
            raw = await _make_chat({**cfg, "model": model}, f"checkin-{uuid.uuid4()}", system).send_message(UserMessage(text=prompt))
            data = _extract_json(raw)
            break
        except Exception as e:
            logger.error(f"Weekly check-in generation failed on {model}: {e}")
    if not data or not data.get("reflection"):
        return None
    tip_by_name = {str(t.get("name", "")).strip().lower(): t.get("tip", "") for t in data.get("tips", []) if isinstance(t, dict)}
    tips = {}
    for i, m in enumerate(members):
        tip = tip_by_name.get(m.get("name", "").strip().lower())
        if not tip and i < len(data.get("tips", [])):
            tip = data["tips"][i].get("tip", "")
        tips[m["id"]] = tip or ""
    doc = {
        "status": "ready", "reflection": str(data["reflection"]).strip(), "tips": tips,
        "stats": {"tasks_completed": len(summary["tasks"]), "notes": len(summary["notes"]), "chat_messages": summary["chat_messages"]},
        "created_at": now_utc().isoformat(),
    }
    await db.weekly_checkins.update_one({"owner": owner, "week": week}, {"$set": doc})
    full = await db.weekly_checkins.find_one({"owner": owner, "week": week})
    for m in members:
        await _push_notification(m["id"], "Your weekly check-in is ready 🌿", doc["reflection"][:110], kind="checkin", ref_id=full["id"])
        content = f"🌿 Weekly check-in\n\n{doc['reflection']}" + (f"\n\nJust for you: {tips[m['id']]}" if tips[m["id"]] else "")
        await db.ai_messages.insert_one({"id": str(uuid.uuid4()), "user_id": m["id"], "role": "assistant", "content": content,
                                         "kind": "checkin", "created_at": now_utc().isoformat()})
    return full


@router.get("/ai/weekly-checkin")
async def weekly_checkin(user: dict = Depends(get_current_user)):
    global _index_ready
    if not _index_ready:
        await db.weekly_checkins.create_index([("owner", 1), ("week", 1)], unique=True)
        _index_ready = True
    owner = user.get("couple_id") or user["id"]
    week = _week_key()
    doc = await db.weekly_checkins.find_one({"owner": owner, "week": week})
    if doc and doc.get("status") == "ready":
        return {"checkin": _view(doc, user["id"]), "generating": False}
    if doc:  # another request is generating; retry if it looks stale (crashed)
        started = datetime.fromisoformat(doc["created_at"])
        if now_utc() - started < timedelta(minutes=2):
            return {"checkin": None, "generating": True}
        await db.weekly_checkins.delete_one({"id": doc["id"]})
    try:
        await db.weekly_checkins.insert_one({"id": str(uuid.uuid4()), "owner": owner, "week": week, "status": "generating", "created_at": now_utc().isoformat()})
    except DuplicateKeyError:
        return {"checkin": None, "generating": True}
    full = await _generate(user, owner, week)
    if not full:
        await db.weekly_checkins.delete_one({"owner": owner, "week": week, "status": "generating"})
        return {"checkin": None, "generating": False}
    return {"checkin": _view(full, user["id"]), "generating": False}
