"""Task Kits: premium bundles of Love Tasks sold in-app.

A kit unlocks for the whole couple (stored on the couple doc, or on the user
when not linked yet). Kit tasks live in ``love_tasks`` with ``kit_slug`` set and
are hidden from the daily pick and task list until the kit is owned.

Endpoints:
  GET  /api/task-kits                         list kits (+ owned flag, task previews)
  GET  /api/task-kits/{slug}                  kit detail
  POST /api/task-kits/{slug}/razorpay/create-order
  POST /api/task-kits/razorpay/verify
  POST /api/task-kits/{slug}/stripe-checkout
  GET  /api/task-kits/stripe-status/{session_id}
  GET|POST /api/admin/task-kits, PATCH|DELETE /api/admin/task-kits/{id}
"""
from __future__ import annotations
import hashlib
import hmac
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from server import (
    db, now_utc, sanitize, get_current_user, require_admin, logger,
    _push_notification, _get_razorpay_keys, _get_stripe_key,
    RAZORPAY_LIB, STRIPE_AVAILABLE, RazorpayVerifyIn,
)
from routers.realtime import broadcast

if RAZORPAY_LIB:
    import razorpay
if STRIPE_AVAILABLE:
    from emergentintegrations.payments.stripe.checkout import StripeCheckout, CheckoutSessionRequest

router = APIRouter(prefix="/api")


# -------- Seed --------
def _t(title, desc, cat, mins, steps):
    return {"title": title, "description": desc, "category": cat, "estimated_minutes": mins,
            "steps": [{"title": s[0], "partner_a_instruction": s[1], "partner_b_instruction": s[2]} for s in steps]}


KIT_SEED = [
    {
        "slug": "date-night-home", "name": "Date Night at Home", "price_inr": 299,
        "tagline": "5 cosy evenings, zero reservations",
        "description": "Turn ordinary evenings into little celebrations with five guided at-home dates.",
        "cover_url": "https://images.unsplash.com/photo-1529634806980-85c3dd6d34ac?auto=format&fit=crop&w=800&q=80",
        "tasks": [
            _t("Candlelit Cook-off", "Cook one dish each and judge with love.", "romantic", 60, [
                ("Pick a secret dish", "Choose something they've never tried.", "Choose a family favourite."),
                ("Cook side by side", "Play the music.", "Set the table with candles."),
                ("Taste and toast", "Give a heartfelt review.", "Toast to your best meal together."),
            ]),
            _t("Living-room Cinema", "Build a blanket fort and watch a film you both pick.", "playful", 120, [
                ("Choose the film", "Pick three options.", "Choose the winner."),
                ("Build the fort", "Gather blankets and pillows.", "Make the snacks."),
                ("Post-film chat", "Share your favourite scene.", "Share which character felt like you."),
            ]),
            _t("Stargazing Balcony", "Lights off, blankets on, phones away.", "romantic", 40, [
                ("Set up outside", "Bring a warm blanket.", "Bring two warm drinks."),
                ("Find three stars", "Name one after a memory.", "Name one after a wish."),
                ("Whisper a dream", "Share a five-year dream.", "Share how you'll support it."),
            ]),
            _t("Board-game Showdown", "Friendly rivalry with a sweet prize.", "playful", 45, [
                ("Agree the prize", "Suggest a sweet reward.", "Suggest a silly forfeit."),
                ("Play two rounds", "Cheer every good move they make.", "Keep score in hearts."),
                ("Winner's wish", "Grant the prize with a smile.", "Accept gracefully either way."),
            ]),
            _t("Slow-dance Playlist", "Make a playlist and dance in the kitchen.", "intimate", 30, [
                ("Pick 3 songs each", "Choose songs from your early days.", "Choose songs that feel like now."),
                ("Dance to every song", "Lead the first song.", "Lead the last song."),
                ("End with a hug", "Hold for 20 seconds.", "Say one thing you love."),
            ]),
        ],
    },
    {
        "slug": "deep-reconnect", "name": "Deep Reconnect", "price_inr": 349,
        "tagline": "Talk, listen and feel close again",
        "description": "Five guided conversations rooted in couples research to rebuild warmth and trust.",
        "cover_url": "https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=800&q=80",
        "tasks": [
            _t("Love Maps", "Learn what's new in each other's inner world.", "intimate", 30, [
                ("Ask 5 questions", "Ask about their current worries.", "Ask about their current joys."),
                ("Listen fully", "Repeat back what you heard.", "Repeat back what you heard."),
                ("Thank each other", "Name one thing you learned.", "Name one thing you learned."),
            ]),
            _t("Appreciation Ritual", "Three specific thank-yous each.", "romantic", 20, [
                ("Write three thank-yous", "Be specific about this week.", "Be specific about this week."),
                ("Read them aloud", "Go first, slowly.", "Go second, with eye contact."),
                ("Keep the notes", "Save them in the Love Notebook.", "Pick a favourite line."),
            ]),
            _t("Repair Conversation", "Gently revisit a small hurt and repair it.", "intimate", 40, [
                ("Choose a small topic", "Suggest something low-stakes.", "Agree it feels safe."),
                ("Use 'I feel' language", "Share your side calmly.", "Share your side calmly."),
                ("Agree one change", "Offer one small change.", "Offer one small change."),
            ]),
            _t("Dreams Within Conflict", "Discover the dream behind a recurring disagreement.", "intimate", 45, [
                ("Name the pattern", "Describe it without blame.", "Describe it without blame."),
                ("Share the dream behind it", "What does this mean to you?", "What does this mean to you?"),
                ("Find common ground", "Suggest a compromise.", "Build on their idea."),
            ]),
            _t("Future Letter", "Write to each other one year from now.", "romantic", 30, [
                ("Write the letter", "Describe your life together in a year.", "Describe your life together in a year."),
                ("Swap and read", "Read theirs quietly.", "Read theirs quietly."),
                ("Pick one shared goal", "Suggest the first step.", "Put it in the calendar."),
            ]),
        ],
    },
    {
        "slug": "spice-sparkle", "name": "Spice & Sparkle", "price_inr": 399, "is_premium": True,
        "tagline": "Playful, flirty and a little daring",
        "description": "Five tasteful, consent-first experiences to bring back the spark.",
        "cover_url": "https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=800&q=80",
        "tasks": [
            _t("Secret Admirer Day", "Leave three flirty notes for them to find.", "playful", 20, [
                ("Write three notes", "Hide them in surprising places.", "Hide them in surprising places."),
                ("Hunt for notes", "Text a hint when they find one.", "Text a hint when they find one."),
                ("Reveal yourselves", "Read your favourite note aloud.", "Read your favourite note aloud."),
            ]),
            _t("Sensory Evening", "Explore taste, touch and scent together.", "intimate", 45, [
                ("Prepare five tastes", "Pick sweet and sour.", "Pick spicy and salty."),
                ("Blindfolded tasting", "Guide them gently.", "Guess each taste."),
                ("Swap roles", "Now you guess.", "Now you guide."),
            ]),
            _t("Massage Exchange", "Ten slow minutes each, no phones.", "intimate", 30, [
                ("Set the mood", "Dim the lights.", "Choose the oil or lotion."),
                ("Give 10 minutes", "Ask what feels good.", "Relax and guide them."),
                ("Swap and share", "Say what you enjoyed most.", "Say what you enjoyed most."),
            ]),
            _t("Dress-up Date", "Dress for a fancy date, even at home.", "romantic", 60, [
                ("Choose a theme", "Suggest a dress code.", "Approve with a twist."),
                ("Get ready separately", "Make an entrance.", "Make an entrance."),
                ("Compliment shower", "Give three compliments.", "Give three compliments."),
            ]),
            _t("Desire Cards", "Share wishes safely with a yes / maybe / no list.", "intimate", 30, [
                ("Write five wishes", "Keep them kind and honest.", "Keep them kind and honest."),
                ("Sort together", "Mark yes, maybe or no.", "Mark yes, maybe or no."),
                ("Pick one 'yes' to try", "Choose a day for it.", "Add a sweet detail."),
            ]),
        ],
    },
]


async def seed_task_kits() -> None:
    for k in KIT_SEED:
        if await db.task_kits.find_one({"slug": k["slug"]}):
            continue
        await db.task_kits.insert_one({
            "id": str(uuid.uuid4()), "slug": k["slug"], "name": k["name"], "tagline": k["tagline"],
            "description": k["description"], "price_inr": k["price_inr"], "cover_url": k["cover_url"],
            "is_premium": k.get("is_premium", False), "is_active": True, "created_at": now_utc().isoformat(),
        })
        for t in k["tasks"]:
            await db.love_tasks.insert_one({
                "id": str(uuid.uuid4()), **{x: t[x] for x in ("title", "description", "category", "estimated_minutes")},
                "media_url": "", "is_active": True, "couple_id": None, "kit_slug": k["slug"],
                "steps": [{"id": str(uuid.uuid4()), **s} for s in t["steps"]],
                "created_at": now_utc().isoformat(),
            })
    logger.info("Task kits ready.")


# -------- Ownership --------
async def owned_kit_slugs(user: dict) -> list:
    owned = set(user.get("unlocked_kits") or [])
    if user.get("couple_id"):
        c = await db.couples.find_one({"id": user["couple_id"]}, {"unlocked_kits": 1})
        owned |= set((c or {}).get("unlocked_kits") or [])
    return sorted(owned)


async def grant_kit(user_id: str, slug: str) -> None:
    user = await db.users.find_one({"id": user_id})
    if not user:
        return
    kit = await db.task_kits.find_one({"slug": slug})
    name = kit["name"] if kit else "Task Kit"
    cid = user.get("couple_id")
    if cid:
        await db.couples.update_one({"id": cid}, {"$addToSet": {"unlocked_kits": slug}})
        couple = await db.couples.find_one({"id": cid})
        for pid in {couple.get("partner_a_id"), couple.get("partner_b_id")} - {None}:
            await _push_notification(pid, "Task Kit unlocked 🎁", f"{name} is ready for you both.", kind="kit", ref_id=slug)
        await broadcast(cid, {"type": "kit_unlocked", "slug": slug})
    else:
        await db.users.update_one({"id": user_id}, {"$addToSet": {"unlocked_kits": slug}})
        await _push_notification(user_id, "Task Kit unlocked 🎁", f"{name} is ready.", kind="kit", ref_id=slug)


async def _kit_view(kit: dict, owned: list) -> dict:
    tasks = []
    async for t in db.love_tasks.find({"kit_slug": kit["slug"], "is_active": True}, {"_id": 0, "id": 1, "title": 1, "description": 1, "category": 1, "estimated_minutes": 1}).sort("created_at", 1):
        tasks.append(t)
    return {**sanitize(kit), "owned": kit["slug"] in owned, "task_count": len(tasks), "tasks": tasks}


@router.get("/task-kits")
async def list_kits(user: dict = Depends(get_current_user)):
    owned = await owned_kit_slugs(user)
    kits = []
    async for k in db.task_kits.find({"is_active": True}).sort("price_inr", 1):
        kits.append(await _kit_view(k, owned))
    return {"kits": kits, "owned": owned}


async def _active_kit(slug: str) -> dict:
    kit = await db.task_kits.find_one({"slug": slug, "is_active": True})
    if not kit:
        raise HTTPException(status_code=404, detail="Kit not found")
    return kit


@router.get("/task-kits/{slug}")
async def get_kit(slug: str, user: dict = Depends(get_current_user)):
    kit = await _active_kit(slug)
    return {"kit": await _kit_view(kit, await owned_kit_slugs(user))}


async def _ensure_not_owned(user: dict, slug: str):
    if slug in await owned_kit_slugs(user):
        raise HTTPException(status_code=400, detail="You already own this kit")


# -------- Razorpay --------
@router.post("/task-kits/{slug}/razorpay/create-order")
async def kit_razorpay_create(slug: str, user: dict = Depends(get_current_user)):
    kit = await _active_kit(slug)
    await _ensure_not_owned(user, slug)
    amount_inr = int(kit["price_inr"])
    keys = await _get_razorpay_keys()
    is_live = RAZORPAY_LIB and keys.get("enabled") and keys.get("key_id") and keys.get("key_secret")
    if is_live:
        try:
            cli = razorpay.Client(auth=(keys["key_id"], keys["key_secret"]))
            rp = cli.order.create({"amount": amount_inr * 100, "currency": "INR", "payment_capture": 1, "notes": {"user_id": user["id"], "kit": slug}})
            order_id, mode = rp["id"], "live"
        except Exception as e:
            logger.warning(f"razorpay kit order failed: {e}")
            raise HTTPException(status_code=502, detail="Payment provider error, please try again")
    else:
        order_id, mode = f"order_mock_{uuid.uuid4().hex[:12]}", "mock"
    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()), "user_id": user["id"], "provider": "razorpay", "order_id": order_id,
        "kit_slug": slug, "amount": amount_inr, "currency": "INR", "status": "initiated",
        "payment_status": "pending", "mode": mode, "created_at": now_utc().isoformat(),
    })
    return {"order_id": order_id, "amount": amount_inr * 100, "currency": "INR", "key_id": keys.get("key_id", ""), "mode": mode, "kit_name": kit["name"]}


@router.post("/task-kits/razorpay/verify")
async def kit_razorpay_verify(body: RazorpayVerifyIn, user: dict = Depends(get_current_user)):
    tx = await db.payment_transactions.find_one({"order_id": body.order_id, "user_id": user["id"], "kit_slug": {"$exists": True}})
    if not tx:
        raise HTTPException(status_code=404, detail="Order not found")
    if tx.get("payment_status") == "paid":
        return {"ok": True, "already": True, "slug": tx["kit_slug"]}
    keys = await _get_razorpay_keys()
    if tx.get("mode") == "live":
        if not body.signature:
            raise HTTPException(status_code=400, detail="Signature required")
        expected = hmac.new(keys.get("key_secret", "").encode(), f"{body.order_id}|{body.payment_id}".encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, body.signature):
            raise HTTPException(status_code=400, detail="Signature verification failed")
    await db.payment_transactions.update_one({"order_id": body.order_id}, {"$set": {"payment_status": "paid", "status": "complete", "payment_id": body.payment_id, "updated_at": now_utc().isoformat()}})
    await grant_kit(user["id"], tx["kit_slug"])
    return {"ok": True, "slug": tx["kit_slug"], "mode": tx.get("mode")}


# -------- Stripe --------
class KitStripeIn(BaseModel):
    origin_url: str = ""


@router.post("/task-kits/{slug}/stripe-checkout")
async def kit_stripe_checkout(slug: str, body: KitStripeIn, request: Request, user: dict = Depends(get_current_user)):
    kit = await _active_kit(slug)
    await _ensure_not_owned(user, slug)
    stripe_key = await _get_stripe_key()
    if not STRIPE_AVAILABLE or not stripe_key:
        raise HTTPException(status_code=503, detail="Card payments are not configured")
    amount_usd = max(0.5, round(float(kit["price_inr"]) / 84.0, 2))
    host = str(request.base_url).rstrip("/")
    origin = (body.origin_url or host).rstrip("/")
    sc = StripeCheckout(api_key=stripe_key, webhook_url=f"{host}/api/webhook/stripe")
    metadata = {"user_id": user["id"], "kit_slug": slug, "kind": "kamoraa_kit"}
    session = await sc.create_checkout_session(CheckoutSessionRequest(
        amount=amount_usd, currency="usd", metadata=metadata,
        success_url=f"{origin}/kits/{slug}?session_id={{CHECKOUT_SESSION_ID}}", cancel_url=f"{origin}/kits/{slug}",
    ))
    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()), "user_id": user["id"], "provider": "stripe", "session_id": session.session_id,
        "kit_slug": slug, "amount": amount_usd, "currency": "usd", "status": "initiated",
        "payment_status": "pending", "metadata": metadata, "created_at": now_utc().isoformat(),
    })
    return {"url": session.url, "session_id": session.session_id}


@router.get("/task-kits/stripe-status/{session_id}")
async def kit_stripe_status(session_id: str, request: Request, user: dict = Depends(get_current_user)):
    tx = await db.payment_transactions.find_one({"session_id": session_id, "user_id": user["id"], "kit_slug": {"$exists": True}})
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if tx.get("payment_status") == "paid":
        return {"payment_status": "paid", "slug": tx["kit_slug"]}
    stripe_key = await _get_stripe_key()
    host = str(request.base_url).rstrip("/")
    try:
        st = await StripeCheckout(api_key=stripe_key, webhook_url=f"{host}/api/webhook/stripe").get_checkout_status(session_id)
    except Exception as e:
        logger.warning(f"kit stripe status failed: {e}")
        return {"payment_status": "pending", "slug": tx["kit_slug"]}
    if st.payment_status == "paid":
        await db.payment_transactions.update_one({"session_id": session_id}, {"$set": {"payment_status": "paid", "status": "complete", "updated_at": now_utc().isoformat()}})
        await grant_kit(user["id"], tx["kit_slug"])
    return {"payment_status": st.payment_status, "slug": tx["kit_slug"]}


# -------- Admin --------
class TaskKitIn(BaseModel):
    slug: str
    name: str
    tagline: str = ""
    description: str = ""
    price_inr: float = 299
    cover_url: str = ""
    is_premium: bool = False
    is_active: bool = True


@router.get("/admin/task-kits")
async def admin_kits(user: dict = Depends(require_admin)):
    kits = []
    async for k in db.task_kits.find().sort("created_at", 1):
        k = sanitize(k)
        k["task_count"] = await db.love_tasks.count_documents({"kit_slug": k["slug"]})
        k["owners"] = await db.couples.count_documents({"unlocked_kits": k["slug"]}) + await db.users.count_documents({"unlocked_kits": k["slug"]})
        kits.append(k)
    return {"kits": kits}


@router.post("/admin/task-kits")
async def admin_create_kit(body: TaskKitIn, user: dict = Depends(require_admin)):
    slug = body.slug.strip().lower().replace(" ", "-")
    if not slug or await db.task_kits.find_one({"slug": slug}):
        raise HTTPException(status_code=400, detail="Slug missing or already used")
    doc = {"id": str(uuid.uuid4()), **body.dict(), "slug": slug, "created_at": now_utc().isoformat()}
    await db.task_kits.insert_one(doc)
    return {"kit": sanitize(doc)}


@router.patch("/admin/task-kits/{kit_id}")
async def admin_update_kit(kit_id: str, body: TaskKitIn, user: dict = Depends(require_admin)):
    kit = await db.task_kits.find_one({"id": kit_id})
    if not kit:
        raise HTTPException(status_code=404, detail="Kit not found")
    payload = body.dict()
    payload.pop("slug")  # slug is immutable (tasks + owners reference it)
    await db.task_kits.update_one({"id": kit_id}, {"$set": payload})
    return {"kit": sanitize(await db.task_kits.find_one({"id": kit_id}))}


@router.delete("/admin/task-kits/{kit_id}")
async def admin_delete_kit(kit_id: str, user: dict = Depends(require_admin)):
    await db.task_kits.update_one({"id": kit_id}, {"$set": {"is_active": False}})
    return {"ok": True}
