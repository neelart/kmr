"""AI Coach ("Ask Kamoraa") powered by Gemini via emergentintegrations.

Endpoints:
  GET    /api/ai/status                 -- enabled flag + daily quota
  GET    /api/ai/messages               -- private coach history for the current user
  DELETE /api/ai/messages               -- clear history
  POST   /api/ai/chat/stream            -- SSE streaming coach reply
  POST   /api/ai/generate/date-ideas    -- 4 AI date ideas (JSON)
  POST   /api/ai/generate/love-task     -- AI love-task draft (JSON)
  POST   /api/ai/love-task/save         -- save draft as a couple-private love task + accept for today
"""
from __future__ import annotations
import asyncio
import json
import os
import re
import uuid
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone

from server import db, now_utc, sanitize, get_current_user, logger

router = APIRouter(prefix="/api")

FREE_DAILY_AI = 5
DEFAULT_MODEL = "gemini-3-flash-preview"
FALLBACK_MODEL = "gemini-3.5-flash"  # used when the primary model is overloaded (503) or out of quota (429)
DEFAULT_PROMPT = (
    "You are Kamoraa, a warm, empathetic couples wellness coach. Give practical, kind, "
    "non-judgemental guidance on communication, connection, romance and everyday intimacy. "
    "Keep replies concise (under 180 words), use gentle language, and suggest one small actionable step. "
    "Never give medical, legal or explicit sexual content; for crises or abuse, encourage professional help."
)


async def _ai_config() -> dict:
    doc = await db.app_settings.find_one({"key": "ai_config"}) or {}
    provider = doc.get("provider") or "gemini"
    if provider == "emergent":
        provider = "gemini"
    key = (doc.get("api_key") or "").strip() or os.environ.get("GEMINI_API_KEY", "") or os.environ.get("EMERGENT_LLM_KEY", "")
    return {
        "provider": provider,
        "model": doc.get("model") or DEFAULT_MODEL,
        "system_prompt": doc.get("system_prompt") or DEFAULT_PROMPT,
        "temperature": float(doc.get("temperature", 0.7)),
        "is_enabled": doc.get("is_enabled", True),
        "api_key": key,
    }


def _today() -> str:
    return now_utc().strftime("%Y-%m-%d")


async def _quota(user: dict) -> dict:
    if user.get("subscription_tier", "free") != "free":
        return {"limit": None, "used": 0, "remaining": None, "unlimited": True}
    doc = await db.ai_usage.find_one({"user_id": user["id"], "date": _today()}) or {}
    used = int(doc.get("count", 0))
    return {"limit": FREE_DAILY_AI, "used": used, "remaining": max(0, FREE_DAILY_AI - used), "unlimited": False}


async def _consume(user: dict):
    """Raise 402 if the free user is out of AI credits, else increment usage."""
    cfg = await _ai_config()
    if not cfg["is_enabled"]:
        raise HTTPException(status_code=503, detail="AI coach is currently disabled by admin")
    if not cfg["api_key"]:
        raise HTTPException(status_code=503, detail="AI coach is not configured")
    q = await _quota(user)
    if not q["unlimited"] and q["remaining"] <= 0:
        raise HTTPException(status_code=402, detail=f"You've used your {FREE_DAILY_AI} free AI messages today. Upgrade for unlimited coaching.")
    if not q["unlimited"]:
        await db.ai_usage.update_one({"user_id": user["id"], "date": _today()}, {"$inc": {"count": 1}}, upsert=True)
    return cfg


async def _refund(user: dict):
    if user.get("subscription_tier", "free") == "free":
        await db.ai_usage.update_one({"user_id": user["id"], "date": _today()}, {"$inc": {"count": -1}})


def _models(cfg: dict) -> List[str]:
    return [cfg["model"]] + ([FALLBACK_MODEL] if cfg["provider"] == "gemini" and cfg["model"] != FALLBACK_MODEL else [])


async def _generate(cfg: dict, user: dict, prompt: str, tag: str) -> str:
    """Non-streaming JSON generation with retry + fallback model; refunds quota on total failure."""
    system = f"{cfg['system_prompt']}\n\nContext: {await _user_context(user)}"
    last = None
    for model in _models(cfg):
        try:
            chat = _make_chat({**cfg, "model": model}, f"{tag}-{uuid.uuid4()}", system)
            return await asyncio.wait_for(chat.send_message(UserMessage(text=prompt)), timeout=40)
        except Exception as e:
            last = e
    logger.error(f"AI {tag} failed: {last}")
    await _refund(user)
    raise HTTPException(status_code=502, detail="AI is busy right now. Please try again in a moment.")


async def _user_context(user: dict) -> str:
    partner_name = None
    cid = user.get("couple_id")
    if cid:
        couple = await db.couples.find_one({"id": cid})
        if couple:
            pid = couple.get("partner_b_id") if user["id"] == couple.get("partner_a_id") else couple.get("partner_a_id")
            if pid:
                p = await db.users.find_one({"id": pid})
                partner_name = p.get("name") if p else None
    energy = user.get("energy_role")
    parts = [f"The user's name is {user.get('name', 'friend')}."]
    if energy:
        parts.append(f"They currently feel more {energy} in energy; adapt tone and suggestions to that energy role.")
    parts.append(f"Their partner is {partner_name}." if partner_name else "They have not linked a partner yet.")
    return " ".join(parts)


def _make_chat(cfg: dict, session_id: str, system: str, history: Optional[List[dict]] = None) -> LlmChat:
    initial = [{"role": "system", "content": system}] + (history or [])
    return (
        LlmChat(api_key=cfg["api_key"], session_id=session_id, system_message=system, initial_messages=initial)
        .with_model(cfg["provider"], cfg["model"])
        .with_params(temperature=cfg["temperature"])
    )


def _extract_json(text: str) -> dict:
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise HTTPException(status_code=502, detail="AI returned an unexpected response, please try again")
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="AI returned an unexpected response, please try again")


@router.get("/ai/status")
async def ai_status(user: dict = Depends(get_current_user)):
    cfg = await _ai_config()
    return {"enabled": bool(cfg["is_enabled"] and cfg["api_key"]), "model": cfg["model"], **(await _quota(user))}


@router.get("/ai/messages")
async def ai_messages(user: dict = Depends(get_current_user)):
    items = []
    async for m in db.ai_messages.find({"user_id": user["id"]}).sort("created_at", -1).limit(100):
        items.append(sanitize(m))
    items.reverse()
    return {"messages": items}


@router.delete("/ai/messages")
async def ai_clear(user: dict = Depends(get_current_user)):
    await db.ai_messages.delete_many({"user_id": user["id"]})
    return {"ok": True}


class ChatIn(BaseModel):
    text: str


def _sse(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


@router.post("/ai/chat/stream")
async def ai_chat_stream(body: ChatIn, user: dict = Depends(get_current_user)):
    text = body.text.strip()[:2000]
    if not text:
        raise HTTPException(status_code=400, detail="Message is empty")
    cfg = await _consume(user)

    history = []
    async for m in db.ai_messages.find({"user_id": user["id"]}).sort("created_at", -1).limit(12):
        history.append({"role": m["role"], "content": m["content"]})
    history.reverse()

    user_msg = {"id": str(uuid.uuid4()), "user_id": user["id"], "role": "user", "content": text, "created_at": now_utc().isoformat()}
    system = f"{cfg['system_prompt']}\n\nContext: {await _user_context(user)}"
    quota = await _quota(user)

    async def gen():
        yield _sse({"user_message": sanitize(dict(user_msg))})
        out = ""
        last = None
        for model in _models(cfg):
            chat = _make_chat({**cfg, "model": model}, f"coach-{user['id']}", system, history)
            try:
                async for ev in chat.stream_message(UserMessage(text=text)):
                    if isinstance(ev, TextDelta):
                        out += ev.content
                        yield _sse({"delta": ev.content})
                    elif isinstance(ev, StreamDone):
                        break
                last = None
                break
            except Exception as e:  # retry only if nothing was streamed yet
                last = e
                if out:
                    break
        if last is not None:
            logger.error(f"AI coach stream failed: {last}")
            await _refund(user)
            yield _sse({"error": "The coach is busy right now. Please try again in a moment."})
            return
        msg = {"id": str(uuid.uuid4()), "user_id": user["id"], "role": "assistant", "content": out.strip(), "created_at": now_utc().isoformat()}
        await db.ai_messages.insert_many([dict(user_msg), dict(msg)])
        yield _sse({"done": True, "message": sanitize(dict(msg)), "remaining": quota["remaining"]})

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


class DateIdeasIn(BaseModel):
    mood: str = "romantic"
    budget: str = "any"
    setting: str = "any"


@router.post("/ai/generate/date-ideas")
async def gen_date_ideas(body: DateIdeasIn, user: dict = Depends(get_current_user)):
    cfg = await _consume(user)
    prompt = (
        f"Suggest 4 creative date ideas for a couple. Mood: {body.mood}. Budget: {body.budget}. Setting: {body.setting}. "
        "Return ONLY valid JSON, no markdown, in this exact shape: "
        '{"ideas":[{"title":"...","description":"one or two warm sentences","duration_minutes":60,"cost":"free|low|medium|high","emoji":"single emoji"}]}'
    )
    raw = await _generate(cfg, user, prompt, "ideas")
    data = _extract_json(raw)
    return {"ideas": data.get("ideas", [])[:6], **(await _quota(user))}


class LoveTaskGenIn(BaseModel):
    theme: str = "reconnect"
    minutes: int = 30


@router.post("/ai/generate/love-task")
async def gen_love_task(body: LoveTaskGenIn, user: dict = Depends(get_current_user)):
    cfg = await _consume(user)
    prompt = (
        f"Design one 'Love Task' for a couple around the theme '{body.theme}', taking about {body.minutes} minutes. "
        "It has 3 steps; each step has a short title plus a separate instruction for Partner A and Partner B. "
        "Return ONLY valid JSON, no markdown, in this exact shape: "
        '{"title":"...","description":"one sentence","category":"romantic|playful|intimate","estimated_minutes":30,'
        '"steps":[{"title":"...","partner_a_instruction":"...","partner_b_instruction":"..."}]}'
    )
    raw = await _generate(cfg, user, prompt, "task")
    data = _extract_json(raw)
    steps = [s for s in data.get("steps", []) if isinstance(s, dict) and s.get("title")][:5]
    if not data.get("title") or not steps:
        raise HTTPException(status_code=502, detail="AI returned an incomplete task, please try again")
    task = {
        "title": str(data["title"])[:120],
        "description": str(data.get("description", ""))[:400],
        "category": data.get("category") if data.get("category") in ("romantic", "playful", "intimate") else "romantic",
        "estimated_minutes": int(data.get("estimated_minutes") or body.minutes),
        "steps": [{"title": s["title"], "partner_a_instruction": s.get("partner_a_instruction", ""), "partner_b_instruction": s.get("partner_b_instruction", "")} for s in steps],
    }
    return {"task": task, **(await _quota(user))}


class StepIn(BaseModel):
    title: str
    partner_a_instruction: str = ""
    partner_b_instruction: str = ""


class SaveTaskIn(BaseModel):
    title: str
    description: str = ""
    category: str = "romantic"
    estimated_minutes: int = 30
    steps: List[StepIn]


@router.post("/ai/love-task/save")
async def save_ai_task(body: SaveTaskIn, user: dict = Depends(get_current_user)):
    if not body.steps:
        raise HTTPException(status_code=400, detail="Task needs at least one step")
    owner = user.get("couple_id") or user["id"]
    task = {
        "id": str(uuid.uuid4()),
        "title": body.title, "description": body.description, "category": body.category,
        "estimated_minutes": body.estimated_minutes, "media_url": "", "is_active": True,
        "steps": [{"id": str(uuid.uuid4()), **s.dict()} for s in body.steps],
        "couple_id": owner, "source": "ai", "created_by": user["id"],
        "created_at": now_utc().isoformat(),
    }
    await db.love_tasks.insert_one(dict(task))
    assignment = {
        "id": str(uuid.uuid4()), "user_id": user["id"], "couple_id": user.get("couple_id"),
        "task_id": task["id"], "scheduled_for": _today(), "status": "accepted",
        "completed_step_ids": [], "created_at": now_utc().isoformat(), "updated_at": now_utc().isoformat(),
    }
    await db.task_assignments.insert_one(dict(assignment))
    return {"task": sanitize(task), "assignment": sanitize(assignment)}
