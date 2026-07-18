"""AI Settings: single-doc admin configuration for future AI Assistant.

Endpoints:
  GET  /api/admin/ai-settings
  PUT  /api/admin/ai-settings
"""
from __future__ import annotations
from typing import Optional, Literal
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from server import db, now_utc, sanitize, require_admin

router = APIRouter(prefix="/api")


class AISettingsIn(BaseModel):
    provider: Literal["openai", "anthropic", "gemini", "emergent"] = "emergent"
    model: str = "gpt-5.2"
    system_prompt: str = "You are Kamoraa's warm, empathetic couples wellness assistant."
    temperature: float = 0.7
    max_tokens: int = 800
    is_enabled: bool = False
    api_key: Optional[str] = ""  # empty means use env fallback


@router.get("/admin/ai-settings")
async def get_ai_settings(user: dict = Depends(require_admin)):
    doc = await db.app_settings.find_one({"key": "ai_config"}) or {}
    k = doc.get("api_key", "")
    return {
        "provider": doc.get("provider", "emergent"),
        "model": doc.get("model", "gpt-5.2"),
        "system_prompt": doc.get("system_prompt", "You are Kamoraa's warm, empathetic couples wellness assistant."),
        "temperature": doc.get("temperature", 0.7),
        "max_tokens": doc.get("max_tokens", 800),
        "is_enabled": doc.get("is_enabled", False),
        "api_key_preview": (k[:6] + "…" + k[-4:]) if k else "",
    }


@router.put("/admin/ai-settings")
async def set_ai_settings(body: AISettingsIn, user: dict = Depends(require_admin)):
    payload = body.dict()
    payload["api_key"] = (payload.get("api_key") or "").strip()
    payload["key"] = "ai_config"
    payload["updated_at"] = now_utc().isoformat()
    await db.app_settings.update_one({"key": "ai_config"}, {"$set": payload}, upsert=True)
    return {"ok": True}
