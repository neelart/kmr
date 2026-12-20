"""Story Mode board games: curated romantic square challenges (admin-editable).

Endpoints:
  GET    /api/games/challenges?intensity=sweet|flirty|spicy
  GET    /api/admin/game-challenges[?intensity]
  POST   /api/admin/game-challenges
  PATCH  /api/admin/game-challenges/{id}
  DELETE /api/admin/game-challenges/{id}
"""
from __future__ import annotations
import uuid
from typing import Optional, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from server import db, now_utc, sanitize, get_current_user, require_admin

router = APIRouter(prefix="/api")

Intensity = Literal["sweet", "flirty", "spicy"]

SEED = {
    "sweet": [
        "Tell your partner one thing they did this week that made you smile.",
        "Hold hands for the next three turns.",
        "Share your favourite memory of your first date.",
        "Give your partner a 20-second hug.",
        "Name three things you admire about your partner.",
        "Describe your partner in exactly three words.",
        "Plan a tiny surprise for tomorrow and hint at it.",
        "Say 'thank you' for something you usually take for granted.",
        "Share a song that reminds you of your partner.",
        "Look into each other's eyes for 30 seconds without talking.",
        "Tell your partner what made you fall for them.",
        "Write a heart on your partner's palm with your finger.",
        "Share one dream you'd love to achieve together.",
        "Give your partner a forehead kiss.",
        "Recreate the pose from your favourite photo together.",
        "Compliment your partner's laugh.",
        "Share a moment you felt really proud of your partner.",
        "Promise one small act of care for this week.",
        "Tell a funny story from your childhood.",
        "Choose a pet name for each other for the rest of the game.",
    ],
    "flirty": [
        "Whisper a compliment in your partner's ear.",
        "Give your partner a slow kiss on the cheek.",
        "Describe the outfit you find them most attractive in.",
        "Wink at your partner every time you roll a 6.",
        "Give a 1-minute shoulder massage.",
        "Tell your partner what you noticed first about them.",
        "Slow dance together for one song.",
        "Kiss your partner's hand like royalty.",
        "Send your partner a flirty text, even though they're right here.",
        "Describe your dream date night in detail.",
        "Trace a word on your partner's back; they guess it.",
        "Share the moment you first wanted to kiss them.",
        "Feed your partner a bite of something sweet.",
        "Sit as close as possible for the next two turns.",
        "Give your partner your best pickup line.",
        "Play with your partner's hair for 30 seconds.",
        "Tell them which feature of theirs you love most.",
        "Kiss your partner for five seconds.",
        "Compliment your partner using only eye contact and a smile.",
        "Plan your next date night right now.",
    ],
    "spicy": [
        "Give your partner a slow kiss on the neck.",
        "Whisper what you'd love to do together later tonight.",
        "Give a 2-minute massage wherever your partner chooses.",
        "Kiss your partner like it's your first kiss.",
        "Share a fantasy date you've never said out loud.",
        "Remove one accessory with your partner's help.",
        "Blindfold your partner and give three gentle kisses.",
        "Tell your partner your favourite way to be touched.",
        "Sit on your partner's lap for the next turn.",
        "Describe the most attractive moment you've shared.",
        "Kiss your partner for ten seconds without using hands.",
        "Let your partner choose where your next kiss lands.",
        "Give your partner a lingering hug from behind.",
        "Share one thing that always makes you feel desired.",
        "Trace your partner's lips with a fingertip.",
        "Plan a 'no phones' evening for just the two of you.",
        "Whisper three things you find irresistible about them.",
        "Take a slow, deep breath together, foreheads touching.",
        "Give your partner a playful bite on the ear.",
        "Winner of this game chooses tonight's romantic plan.",
    ],
}


async def _ensure_seed():
    if await db.game_challenges.count_documents({}) > 0:
        return
    docs = []
    for intensity, items in SEED.items():
        for i, text in enumerate(items):
            docs.append({"id": str(uuid.uuid4()), "text": text, "intensity": intensity, "order": i,
                         "is_active": True, "created_at": now_utc().isoformat()})
    await db.game_challenges.insert_many(docs)


@router.get("/games/challenges")
async def list_challenges(intensity: Intensity = "sweet", user: dict = Depends(get_current_user)):
    await _ensure_seed()
    items = []
    async for c in db.game_challenges.find({"intensity": intensity, "is_active": True}).sort("order", 1):
        items.append({"id": c["id"], "text": c["text"], "intensity": c["intensity"]})
    return {"challenges": items}


class ChallengeIn(BaseModel):
    text: str
    intensity: Intensity = "sweet"
    is_active: bool = True


class ChallengeUpdateIn(BaseModel):
    text: Optional[str] = None
    intensity: Optional[Intensity] = None
    is_active: Optional[bool] = None


@router.get("/admin/game-challenges")
async def admin_list(intensity: Optional[Intensity] = None, user: dict = Depends(require_admin)):
    await _ensure_seed()
    q = {"intensity": intensity} if intensity else {}
    items = []
    async for c in db.game_challenges.find(q).sort([("intensity", 1), ("order", 1)]):
        items.append(sanitize(c))
    return {"challenges": items}


@router.post("/admin/game-challenges")
async def admin_create(body: ChallengeIn, user: dict = Depends(require_admin)):
    if not body.text.strip():
        raise HTTPException(status_code=400, detail="Challenge text is required")
    last = await db.game_challenges.find_one({"intensity": body.intensity}, sort=[("order", -1)])
    doc = {"id": str(uuid.uuid4()), "text": body.text.strip(), "intensity": body.intensity,
           "order": (last or {}).get("order", -1) + 1, "is_active": body.is_active, "created_at": now_utc().isoformat()}
    await db.game_challenges.insert_one(dict(doc))
    return {"challenge": sanitize(doc)}


@router.patch("/admin/game-challenges/{cid}")
async def admin_update(cid: str, body: ChallengeUpdateIn, user: dict = Depends(require_admin)):
    update = {k: v for k, v in body.dict().items() if v is not None}
    if "text" in update:
        update["text"] = update["text"].strip()
    r = await db.game_challenges.update_one({"id": cid}, {"$set": update})
    if r.matched_count == 0:
        raise HTTPException(status_code=404, detail="Challenge not found")
    return {"challenge": sanitize(await db.game_challenges.find_one({"id": cid}))}


@router.delete("/admin/game-challenges/{cid}")
async def admin_delete(cid: str, user: dict = Depends(require_admin)):
    r = await db.game_challenges.delete_one({"id": cid})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Challenge not found")
    return {"ok": True}
