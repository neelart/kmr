"""AI Settings: single-doc admin configuration for future AI Assistant.

Endpoints:
  GET  /api/admin/ai-settings
  PUT  /api/admin/ai-settings
"""
from __future__ import annotations
import os
from typing import Optional, Literal
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from server import db, now_utc, sanitize, require_admin
from .ai_coach import DEFAULT_PROMPT, DEFAULT_MODEL

router = APIRouter(prefix="/api")


class AISettingsIn(BaseModel):
    provider: Literal["openai", "anthropic", "gemini", "emergent"] = "gemini"
    model: str = DEFAULT_MODEL
    system_prompt: str = DEFAULT_PROMPT
    temperature: float = 0.7
    max_tokens: int = 800
    is_enabled: bool = True
    api_key: Optional[str] = ""  # empty means use env fallback


@router.get("/admin/ai-settings")
async def get_ai_settings(user: dict = Depends(require_admin)):
    doc = await db.app_settings.find_one({"key": "ai_config"}) or {}
    k = doc.get("api_key", "") or os.environ.get("GEMINI_API_KEY", "")
    return {
        "provider": doc.get("provider", "gemini"),
        "model": doc.get("model") or DEFAULT_MODEL,
        "system_prompt": doc.get("system_prompt") or DEFAULT_PROMPT,
        "temperature": doc.get("temperature", 0.7),
        "max_tokens": doc.get("max_tokens", 800),
        "is_enabled": doc.get("is_enabled", True),
        "api_key_preview": ("••••" + k[-4:]) if k else "",
    }


@router.put("/admin/ai-settings")
async def set_ai_settings(body: AISettingsIn, user: dict = Depends(require_admin)):
    payload = body.dict()
    key = (payload.pop("api_key", "") or "").strip()
    if key:  # blank keeps the existing key
        payload["api_key"] = key
    payload["key"] = "ai_config"
    payload["updated_at"] = now_utc().isoformat()
    await db.app_settings.update_one({"key": "ai_config"}, {"$set": payload}, upsert=True)
    return {"ok": True}
