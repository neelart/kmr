"""Couple routes: invite/link/me (moved from server.py), first-met date and
the Relationship Score shown as the Home hero.
"""
from __future__ import annotations
import uuid
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from server import db, now_utc, sanitize, gen_code, get_current_user, LinkPartnerIn, _push_notification
from routers.realtime import broadcast

router = APIRouter(prefix="/api")


def _partner_id(couple: dict, user_id: str) -> Optional[str]:
    if not couple:
        return None
    return couple.get("partner_b_id") if user_id == couple.get("partner_a_id") else couple.get("partner_a_id")


@router.post("/couples/invite")
async def create_invite(user: dict = Depends(get_current_user)):
    if user.get("couple_id"):
        couple = await db.couples.find_one({"id": user["couple_id"]})
        if couple and couple.get("partner_b_id"):
            raise HTTPException(status_code=400, detail="Already linked to a partner")
        if couple:
            return {"invite_code": couple["invite_code"], "couple_id": couple["id"]}
    code = gen_code(6)
    cid = str(uuid.uuid4())
    await db.couples.insert_one({
        "id": cid, "partner_a_id": user["id"], "partner_b_id": None, "invite_code": code,
        "linked_at": None, "met_on": user.get("met_on"), "created_at": now_utc().isoformat(),
    })
    await db.users.update_one({"id": user["id"]}, {"$set": {"couple_id": cid}})
    return {"invite_code": code, "couple_id": cid}


@router.post("/couples/link")
async def link_partner(body: LinkPartnerIn, user: dict = Depends(get_current_user)):
    couple = await db.couples.find_one({"invite_code": body.invite_code.strip().upper()})
    if not couple:
        raise HTTPException(status_code=404, detail="Invalid invite code")
    if couple["partner_a_id"] == user["id"]:
        raise HTTPException(status_code=400, detail="You cannot link to yourself")
    if couple.get("partner_b_id"):
        raise HTTPException(status_code=400, detail="This couple is already linked")
    update = {"partner_b_id": user["id"], "linked_at": now_utc().isoformat()}
    if not couple.get("met_on") and user.get("met_on"):
        update["met_on"] = user["met_on"]
    await db.couples.update_one({"id": couple["id"]}, {"$set": update})
    await db.users.update_one({"id": user["id"]}, {"$set": {"couple_id": couple["id"], "role": "partner_b"}})
    await db.users.update_one({"id": couple["partner_a_id"]}, {"$set": {"role": "partner_a"}})
    await _push_notification(couple["partner_a_id"], "You're connected 💞", f"{user['name']} joined you on Kamoraa.", kind="couple")
    return {"ok": True, "couple_id": couple["id"]}


@router.get("/couples/me")
async def my_couple(user: dict = Depends(get_current_user)):
    if not user.get("couple_id"):
        return {"couple": None, "partner": None, "met_on": user.get("met_on")}
    couple = await db.couples.find_one({"id": user["couple_id"]})
    if not couple:
        return {"couple": None, "partner": None, "met_on": user.get("met_on")}
    partner = None
    pid = _partner_id(couple, user["id"])
    if pid:
        p = await db.users.find_one({"id": pid})
        if p:
            partner = {"id": p["id"], "name": p["name"], "role": p.get("role")}
    couple = sanitize(couple)
    return {"couple": couple, "partner": partner, "met_on": couple.get("met_on")}


class MetOnIn(BaseModel):
    met_on: Optional[str] = None  # YYYY-MM-DD, null clears


@router.patch("/couples/met-on")
async def set_met_on(body: MetOnIn, user: dict = Depends(get_current_user)):
    value = None
    if body.met_on:
        try:
            d = date.fromisoformat(body.met_on[:10])
        except ValueError:
            raise HTTPException(status_code=400, detail="Use a valid date (YYYY-MM-DD)")
        if d > (now_utc() + timedelta(days=1)).date():
            raise HTTPException(status_code=400, detail="That date is in the future")
        if d.year < 1940:
            raise HTTPException(status_code=400, detail="Please pick a realistic date")
        value = d.isoformat()
    cid = user.get("couple_id")
    if cid:
        couple = await db.couples.find_one({"id": cid})
        await db.couples.update_one({"id": cid}, {"$set": {"met_on": value, "met_on_set_by": user["id"]}})
        pid = _partner_id(couple, user["id"])
        if pid and value:
            await _push_notification(pid, "Your story starts here 💗", f"{user['name']} set the day you met: {value}", kind="couple")
        await broadcast(cid, {"type": "couple", "met_on": value}, exclude_user=user["id"])
    else:
        await db.users.update_one({"id": user["id"]}, {"$set": {"met_on": value}})
    return {"met_on": value}


# -------- Relationship score --------
COMPONENTS = [
    # key, label, max points, weekly target, tip
    ("tasks", "Love tasks", 30, 4, "Finish one Love Task together this week."),
    ("talk", "Conversations", 20, 40, "Send a sweet message or ask a deep question."),
    ("together", "Time together", 25, 7, "Open Kamoraa together a little every day."),
    ("memories", "Memories", 15, 4, "Write a note or save a date in your calendar."),
    ("growth", "Growth", 10, 5, "Ask Kamoraa coach for a gentle next step."),
]


def _label(score: int) -> str:
    if score >= 85:
        return "Soulmates"
    if score >= 70:
        return "Thriving"
    if score >= 50:
        return "Growing strong"
    if score >= 25:
        return "Blossoming"
    return "Just beginning"


async def _counts(ids: list, cid: Optional[str], end: datetime) -> dict:
    s7, e = (end - timedelta(days=7)).isoformat(), end.isoformat()
    s30 = (end - timedelta(days=30)).isoformat()
    tasks = await db.task_assignments.count_documents({"user_id": {"$in": ids}, "status": "completed", "completed_at": {"$gte": s7, "$lt": e}})
    talk = await db.chat_messages.count_documents({"couple_id": cid, "created_at": {"$gte": s7, "$lt": e}}) if cid else 0
    days = set()
    async for a in db.activities.find({"user_id": {"$in": ids}, "timestamp": {"$gte": s7, "$lt": e}}, {"timestamp": 1}):
        days.add(a["timestamp"][:10])
    async for a in db.task_assignments.find({"user_id": {"$in": ids}, "updated_at": {"$gte": s7, "$lt": e}}, {"updated_at": 1}):
        days.add(a["updated_at"][:10])
    async for d in db.daily_presence.find({"user_id": {"$in": ids}, "date": {"$gte": s7[:10], "$lt": e[:10]}}, {"date": 1}):
        days.add(d["date"])
    if cid:
        async for m in db.chat_messages.find({"couple_id": cid, "created_at": {"$gte": s7, "$lt": e}}, {"created_at": 1}):
            days.add(m["created_at"][:10])
    mem_q = {"couple_id": cid} if cid else {"author_id": {"$in": ids}}
    memories = await db.notebook_entries.count_documents({**mem_q, "created_at": {"$gte": s30, "$lt": e}})
    cal_q = {"couple_id": cid} if cid else {"user_id": {"$in": ids}}
    memories += await db.calendar_events.count_documents({**cal_q, "created_at": {"$gte": s30, "$lt": e}})
    growth = await db.ai_messages.count_documents({"user_id": {"$in": ids}, "role": "user", "created_at": {"$gte": s7, "$lt": e}})
    return {"tasks": tasks, "talk": talk, "together": len(days), "memories": memories, "growth": growth}


def _score(counts: dict) -> tuple:
    total = 0.0
    parts = []
    for key, label, mx, target, tip in COMPONENTS:
        n = counts.get(key, 0)
        pts = round(min(n / target, 1.0) * mx, 1)
        total += pts
        parts.append({"key": key, "label": label, "points": pts, "max": mx, "count": n, "target": target, "tip": tip})
    return int(round(total)), parts


@router.get("/couples/score")
async def relationship_score(user: dict = Depends(get_current_user)):
    cid = user.get("couple_id")
    ids = [user["id"]]
    if cid:
        couple = await db.couples.find_one({"id": cid})
        pid = _partner_id(couple, user["id"])
        if pid:
            ids.append(pid)
    now = now_utc()
    # Opening Kamoraa counts towards "Time together"
    await db.daily_presence.update_one({"user_id": user["id"], "date": now.strftime("%Y-%m-%d")}, {"$set": {"seen_at": now.isoformat()}}, upsert=True)
    end = now + timedelta(days=1)  # include all of today
    score, parts = _score(await _counts(ids, cid, end))
    prev, _ = _score(await _counts(ids, cid, end - timedelta(days=7)))
    weakest = min(parts, key=lambda p: p["points"] / p["max"])
    return {
        "score": score,
        "label": _label(score),
        "delta": score - prev,
        "components": parts,
        "next_step": weakest["tip"],
    }
