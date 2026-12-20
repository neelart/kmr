"""Love Task routes + love analytics (moved from server.py).

Partner progress changes are pushed live over the couple WebSocket
(``{"type": "task", "task_id": ...}``). Tasks belonging to a Task Kit are only
visible / startable once the couple owns the kit.
"""
from __future__ import annotations
import random
import uuid
from datetime import timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from server import (
    db, now_utc, sanitize, get_current_user,
    TaskAcceptIn, TaskUpdateIn, TaskStepCheckIn,
)
from routers.realtime import broadcast
from routers.task_kits import owned_kit_slugs

router = APIRouter(prefix="/api")


async def _partner_id(user: dict) -> Optional[str]:
    cid = user.get("couple_id")
    if not cid:
        return None
    couple = await db.couples.find_one({"id": cid})
    if not couple:
        return None
    return couple.get("partner_b_id") if user["id"] == couple.get("partner_a_id") else couple.get("partner_a_id")


async def _assert_kit_access(task: dict, user: dict) -> None:
    slug = task.get("kit_slug")
    if slug and slug not in await owned_kit_slugs(user):
        raise HTTPException(status_code=403, detail="Unlock this Task Kit to start the task")


async def _notify_task(user: dict, task_id: str, action: str) -> None:
    await broadcast(user.get("couple_id"), {"type": "task", "task_id": task_id, "user_id": user["id"], "action": action}, exclude_user=user["id"])


@router.get("/tasks")
async def list_tasks(user: dict = Depends(get_current_user)):
    owner = user.get("couple_id") or user["id"]
    owned = await owned_kit_slugs(user)
    q = {"is_active": True, "couple_id": {"$in": [None, owner]}, "kit_slug": {"$in": [None, *owned]}}
    items = []
    async for t in db.love_tasks.find(q).sort("created_at", -1):
        items.append(sanitize(t))
    return {"tasks": items}


@router.get("/tasks/today")
async def today_task(user: dict = Depends(get_current_user)):
    # Deterministic pick per COUPLE per day so partners share the same task
    items = []
    async for t in db.love_tasks.find({"is_active": True, "couple_id": None, "kit_slug": None}):
        items.append(sanitize(t))
    if not items:
        return {"task": None, "assignment": None, "partner_assignment": None}
    couple_seed_key = user.get("couple_id") or user["id"]
    seed = int(now_utc().strftime("%Y%m%d")) + sum(ord(c) for c in couple_seed_key[:8])
    task = random.Random(seed).choice(items)
    today_iso = now_utc().strftime("%Y-%m-%d")
    assignment = await db.task_assignments.find_one({"user_id": user["id"], "task_id": task["id"], "scheduled_for": today_iso})
    partner_assignment = None
    pid = await _partner_id(user)
    if pid:
        partner_assignment = await db.task_assignments.find_one({"user_id": pid, "task_id": task["id"], "scheduled_for": today_iso})
    return {
        "task": task,
        "assignment": sanitize(assignment) if assignment else None,
        "partner_assignment": sanitize(partner_assignment) if partner_assignment else None,
    }


@router.post("/tasks/accept")
async def accept_task(body: TaskAcceptIn, user: dict = Depends(get_current_user)):
    task = await db.love_tasks.find_one({"id": body.task_id, "is_active": True})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    await _assert_kit_access(task, user)
    scheduled_for = body.scheduled_for or now_utc().strftime("%Y-%m-%d")
    existing = await db.task_assignments.find_one({"user_id": user["id"], "task_id": body.task_id, "scheduled_for": scheduled_for})
    if existing:
        return {"assignment": sanitize(existing)}
    doc = {
        "id": str(uuid.uuid4()), "user_id": user["id"], "couple_id": user.get("couple_id"),
        "task_id": body.task_id, "scheduled_for": scheduled_for, "status": "accepted",
        "completed_step_ids": [], "created_at": now_utc().isoformat(), "updated_at": now_utc().isoformat(),
    }
    await db.task_assignments.insert_one(doc)
    await _notify_task(user, body.task_id, "accepted")
    return {"assignment": sanitize(doc)}


@router.patch("/tasks/assignments/{assignment_id}")
async def update_assignment(assignment_id: str, body: TaskUpdateIn, user: dict = Depends(get_current_user)):
    asg = await db.task_assignments.find_one({"id": assignment_id, "user_id": user["id"]})
    if not asg:
        raise HTTPException(status_code=404, detail="Assignment not found")
    update: dict = {"updated_at": now_utc().isoformat()}
    if body.action == "complete":
        update["status"] = "completed"
        update["completed_at"] = now_utc().isoformat()
    elif body.action == "skip":
        update["status"] = "skipped"
    elif body.action == "reschedule":
        update["status"] = "rescheduled"
        update["scheduled_for"] = body.scheduled_for or (now_utc() + timedelta(days=1)).strftime("%Y-%m-%d")
    if body.completed_step_ids is not None:
        update["completed_step_ids"] = body.completed_step_ids
    await db.task_assignments.update_one({"id": assignment_id}, {"$set": update})
    asg = await db.task_assignments.find_one({"id": assignment_id})
    await _notify_task(user, asg["task_id"], body.action)
    return {"assignment": sanitize(asg)}


@router.post("/tasks/assignments/{assignment_id}/check-step")
async def check_step(assignment_id: str, body: TaskStepCheckIn, user: dict = Depends(get_current_user)):
    asg = await db.task_assignments.find_one({"id": assignment_id, "user_id": user["id"]})
    if not asg:
        raise HTTPException(status_code=404, detail="Assignment not found")
    completed = set(asg.get("completed_step_ids", []) or [])
    if body.done:
        completed.add(body.step_id)
    else:
        completed.discard(body.step_id)
    await db.task_assignments.update_one({"id": assignment_id}, {"$set": {"completed_step_ids": list(completed), "updated_at": now_utc().isoformat()}})
    asg = await db.task_assignments.find_one({"id": assignment_id})
    await _notify_task(user, asg["task_id"], "step")
    return {"assignment": sanitize(asg)}


@router.get("/tasks/{task_id}/progress")
async def task_progress(task_id: str, date: Optional[str] = None, user: dict = Depends(get_current_user)):
    target_date = date or now_utc().strftime("%Y-%m-%d")
    task = await db.love_tasks.find_one({"id": task_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    await _assert_kit_access(task, user)
    mine = await db.task_assignments.find_one({"user_id": user["id"], "task_id": task_id, "scheduled_for": target_date})
    partner = None
    partner_info = None
    pid = await _partner_id(user)
    if pid:
        partner = await db.task_assignments.find_one({"user_id": pid, "task_id": task_id, "scheduled_for": target_date})
        p = await db.users.find_one({"id": pid})
        if p:
            partner_info = {"id": p["id"], "name": p["name"], "role": p.get("role"), "energy_role": p.get("energy_role")}
    return {
        "task": sanitize(task),
        "mine": sanitize(mine) if mine else None,
        "partner": sanitize(partner) if partner else None,
        "partner_info": partner_info,
    }


@router.get("/tasks/assignments")
async def my_assignments(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"user_id": user["id"]}
    if status:
        q["status"] = status
    items = []
    async for a in db.task_assignments.find(q).sort("scheduled_for", -1).limit(50):
        task = await db.love_tasks.find_one({"id": a["task_id"]})
        items.append({**sanitize(a), "task": sanitize(task) if task else None})
    return {"assignments": items}


@router.get("/tasks/upcoming")
async def upcoming_tasks(user: dict = Depends(get_current_user)):
    today_iso = now_utc().strftime("%Y-%m-%d")
    items = []
    async for a in db.task_assignments.find({"user_id": user["id"], "status": {"$in": ["accepted", "rescheduled"]}, "scheduled_for": {"$gte": today_iso}}).sort("scheduled_for", 1).limit(10):
        task = await db.love_tasks.find_one({"id": a["task_id"]})
        items.append({**sanitize(a), "task": sanitize(task) if task else None})
    return {"upcoming": items}


# -------- Analytics --------
@router.get("/analytics/love")
async def love_analytics(user: dict = Depends(get_current_user)):
    week_start = (now_utc() - timedelta(days=7)).isoformat()
    tasks_completed = await db.task_assignments.count_documents({"user_id": user["id"], "status": "completed", "completed_at": {"$gte": week_start}})
    all_completed = await db.task_assignments.count_documents({"user_id": user["id"], "status": "completed"})
    active_dates = set()
    async for a in db.activities.find({"user_id": user["id"], "timestamp": {"$gte": week_start}}):
        active_dates.add(a["timestamp"][:10])
    async for a in db.task_assignments.find({"user_id": user["id"], "updated_at": {"$gte": week_start}}):
        active_dates.add(a["updated_at"][:10])
    notes_count = await db.notebook_entries.count_documents({"couple_id": user.get("couple_id") or "__none__"})
    if tasks_completed >= 5:
        message = f"You've created {tasks_completed} meaningful moments this week ❤️"
    elif tasks_completed >= 1:
        message = "Great consistency this week — keep going ✨"
    else:
        message = "You're growing closer every day ❤️"
    return {
        "tasks_completed_week": tasks_completed,
        "tasks_completed_total": all_completed,
        "active_days_week": len(active_dates),
        "notebook_entries": notes_count,
        "message": message,
    }
