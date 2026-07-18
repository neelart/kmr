from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import random
import string
import logging
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

import bcrypt
import jwt
import hmac
import hashlib
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# Payment SDKs (optional; graceful if unavailable)
try:
    from emergentintegrations.payments.stripe.checkout import (
        StripeCheckout, CheckoutSessionRequest, CheckoutSessionResponse, CheckoutStatusResponse,
    )
    STRIPE_AVAILABLE = True
except Exception:
    STRIPE_AVAILABLE = False

try:
    import razorpay
    RAZORPAY_LIB = True
except Exception:
    RAZORPAY_LIB = False

# -------- Config --------
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = "HS256"
ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "admin@kamoraa.com")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "Admin@1a")
DEMO_A_EMAIL = os.environ.get("DEMO_PARTNER_A_EMAIL", "partnera@kamoraa.com")
DEMO_B_EMAIL = os.environ.get("DEMO_PARTNER_B_EMAIL", "partnerb@kamoraa.com")
DEMO_PASSWORD = os.environ.get("DEMO_PARTNER_PASSWORD", "Admin@1a")
STRIPE_API_KEY = os.environ.get("STRIPE_API_KEY", "")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Kamoraa API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("kamoraa")


# -------- Helpers --------
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def create_token(user_id: str, email: str, role: str, kind: str = "access", days: int = 7) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "type": kind,
        "exp": now_utc() + timedelta(days=days),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])


def gen_code(length: int = 6) -> str:
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=length))


def sanitize(doc: dict) -> dict:
    if not doc:
        return doc
    doc.pop("_id", None)
    doc.pop("password_hash", None)
    return doc


async def get_current_user(request: Request) -> dict:
    token = None
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        token = auth[7:]
    if not token:
        token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = decode_token(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return sanitize(user)


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    return user


# -------- Models --------
class SignupIn(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: Literal["partner_a", "partner_b"] = "partner_a"


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class AdminLoginIn(BaseModel):
    username: str
    password: str


class PreferencesIn(BaseModel):
    fav_food: Optional[str] = ""
    fav_color: Optional[str] = ""
    comfort_zones: List[str] = []
    important_dates: List[dict] = []  # [{label, date}]


class UpdateProfileIn(BaseModel):
    name: Optional[str] = None
    preferences: Optional[PreferencesIn] = None
    theme: Optional[Literal["light", "dark", "system"]] = None
    energy_role: Optional[Literal["masculine", "feminine"]] = None


class LinkPartnerIn(BaseModel):
    invite_code: str


class DeckIn(BaseModel):
    name: str
    slug: str
    description: str = ""
    card_count: int = 0
    unlock_level: int = 0
    is_visible: bool = True
    cover_image_url: str = ""


class CardIn(BaseModel):
    deck_id: str
    title: str
    instruction: str
    partner_a_content: str
    partner_b_content: str
    media_url: str = ""
    qr_code_id: str = ""
    is_active: bool = True


class ActivityIn(BaseModel):
    card_id: str
    action: Literal["played", "saved", "done", "skipped", "planned"]


class UnlockCodeIn(BaseModel):
    deck_id: str
    count: int = 1


class RedeemCodeIn(BaseModel):
    code: str


class SubscribeIn(BaseModel):
    plan: Literal[
        "monthly", "yearly", "kamasutra",
        "pro_love_monthly", "pro_love_yearly",
        "unlimited_love_monthly", "unlimited_love_yearly",
    ]


# -------- Startup & Seed --------
DECK_SEED = [
    {
        "slug": "blooming",
        "name": "Blooming",
        "description": "Gentle prompts to nurture emotional bonding.",
        "unlock_level": 0,
        "cover_image_url": "https://images.pexels.com/photos/7723477/pexels-photo-7723477.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
    },
    {
        "slug": "romance",
        "name": "Romance",
        "description": "Warm, playful rituals to deepen connection.",
        "unlock_level": 1,
        "cover_image_url": "https://images.unsplash.com/photo-1774814318335-2862c91a8bd4?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzMjd8MHwxfHNlYXJjaHwzfHxhYnN0cmFjdCUyMGNvdXBsZSUyMHNpbGhvdWV0dGUlMjBzdW5zZXR8ZW58MHx8fHwxNzc2Nzg4NjMxfDA&ixlib=rb-4.1.0&q=85",
    },
    {
        "slug": "passion",
        "name": "Passion",
        "description": "Tasteful invitations for guided intimacy.",
        "unlock_level": 2,
        "cover_image_url": "https://images.unsplash.com/photo-1614992528406-ea2dd88ea7bc?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2NzB8MHwxfHNlYXJjaHw0fHxhYnN0cmFjdCUyMGZpcmUlMjBkYXJrfGVufDB8fHx8MTc3Njc4ODY0Mnww&ixlib=rb-4.1.0&q=85",
    },
    {
        "slug": "kamasutra",
        "name": "Kamasutra",
        "description": "Premium mindful intimacy experiences.",
        "unlock_level": 3,
        "cover_image_url": "https://images.unsplash.com/photo-1647104568641-bd427704384c?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2NzF8MHwxfHNlYXJjaHwyfHxnb2xkJTIwcmluZ3MlMjBkYXJrJTIwYmFja2dyb3VuZHxlbnwwfHx8fDE3NzY3ODg2NDJ8MA&ixlib=rb-4.1.0&q=85",
    },
]

CARD_SEED = {
    "blooming": [
        ("Eye Gaze Ritual", "Sit facing each other for 2 minutes in silent eye contact.",
         "Lead the moment. Take your partner's hands gently and begin.",
         "Receive the moment. Breathe slowly and soften your gaze."),
        ("Gratitude Exchange", "Share 3 things you appreciate about each other today.",
         "Start first. Speak from the heart, not the mind.",
         "Listen fully, then share your three when they finish."),
        ("Memory Lane", "Recall the moment you knew this was special.",
         "Describe where you were and what you felt.",
         "Add one detail they forgot. Make them smile."),
        ("Silent Hug", "Hold each other without speaking for 60 seconds.",
         "Initiate the embrace. Set the tempo.",
         "Soften into them. Let your shoulders drop."),
        ("One Kind Truth", "Share one thing you have never said out loud.",
         "Go first. Vulnerability is strength.",
         "Receive without fixing. Just witness them."),
    ],
    "romance": [
        ("Candlelit Dinner Plan", "Plan a candlelit dinner at home this week.",
         "Choose the playlist and the menu.",
         "Choose the outfit and the table setting."),
        ("Slow Dance", "Play one song and slow dance in the living room.",
         "Pick the song. Lead the dance.",
         "Follow the lead. Close your eyes for the last 30 seconds."),
        ("Love Letter", "Write a one-paragraph letter for your partner now.",
         "Write about a future memory you want to create.",
         "Write about a past moment that still warms you."),
        ("Massage Trade", "Five minutes of shoulder massage each.",
         "Give first. Use warm hands and slow pressure.",
         "Receive first, then return the favor with care."),
        ("Weekend Escape", "Plan a 24-hour getaway together.",
         "Pick the destination and the transport.",
         "Pick the stay and one surprise activity."),
    ],
    "passion": [
        ("Whispered Intentions", "Share one desire you want to explore together.",
         "Whisper it softly when the lights are low.",
         "Respond with what excites you in what they said."),
        ("Slow Kiss", "A three-minute kiss with no agenda.",
         "Initiate gently. Keep your hands on their face.",
         "Match their tempo. Smile halfway through."),
        ("Sensory Blindfold", "Take turns describing textures with eyes closed.",
         "Guide them through 3 textures you chose.",
         "Describe each texture out loud as you feel it."),
        ("Favorite Place", "Kiss your partner's favorite spot of yours.",
         "Name the spot first, then let them lead.",
         "Receive slowly. Tell them what you feel."),
        ("Shared Breath", "Five minutes of synchronized breathing face to face.",
         "Set the pace. Inhale for 4, exhale for 6.",
         "Match their rhythm. Close your eyes after one minute."),
    ],
    "kamasutra": [
        ("Sacred Space", "Create a mindful space with low light and music.",
         "Choose the scent and the lighting.",
         "Choose the music and the textures."),
        ("Mirroring", "Move in silent mirror of each other for one song.",
         "Lead the first half with slow movements.",
         "Lead the second half. Surprise them."),
        ("Slow Worship", "Spend 5 minutes tracing your partner's hands.",
         "Begin at the fingertips. Stay unhurried.",
         "Describe one word you feel for every finger."),
        ("Gratitude Touch", "Touch 3 places you are grateful they have.",
         "Name each place as you touch it.",
         "Share one memory for each place they chose."),
        ("Moment of Stillness", "Hold each other in stillness for 3 minutes at the end.",
         "Rest your forehead on theirs.",
         "Match your heartbeat to theirs."),
    ],
}

DAILY_FEED_SEED = [
    ("romantic", "Write a short note and leave it in their wallet."),
    ("romantic", "Send a voice memo describing one thing you love today."),
    ("romantic", "Plan a surprise 20-minute walk at sunset."),
    ("playful", "Create a two-song playlist for tonight."),
    ("playful", "Invent a new nickname that only you two know."),
    ("playful", "Share the most embarrassing song on your phone."),
    ("playful", "Challenge: make them laugh within 60 seconds."),
    ("intimate", "Light a candle together and share a silent toast."),
    ("intimate", "Share a 30-second uninterrupted hug."),
    ("intimate", "Whisper one thing you appreciate about their presence."),
]

TND_SEED = [
    # Set 1
    {"type": "truth", "text": "What was the first moment you felt loved by me?", "set": 1},
    {"type": "truth", "text": "Which of my quirks do you secretly adore?", "set": 1},
    {"type": "truth", "text": "What do you wish we did more often?", "set": 1},
    {"type": "truth", "text": "Which memory of us would you relive first?", "set": 1},
    {"type": "truth", "text": "What is one promise you want to keep to me?", "set": 1},
    {"type": "dare", "text": "Sing the chorus of our song out loud.", "set": 1},
    {"type": "dare", "text": "Send me a voice note right now with 3 compliments.", "set": 1},
    {"type": "dare", "text": "Slow dance with me for one full song.", "set": 1},
    {"type": "dare", "text": "Write 'I love you' on my palm with your finger.", "set": 1},
    {"type": "dare", "text": "Recreate our first date photo.", "set": 1},
    # Set 2
    {"type": "truth", "text": "What is one dream we have not said out loud yet?", "set": 2},
    {"type": "truth", "text": "When did you feel most safe with me?", "set": 2},
    {"type": "truth", "text": "What is your favorite silence we have shared?", "set": 2},
    {"type": "truth", "text": "What would you change about our mornings?", "set": 2},
    {"type": "truth", "text": "Which of my laughs is your favorite?", "set": 2},
    {"type": "dare", "text": "Give me a 60-second shoulder massage.", "set": 2},
    {"type": "dare", "text": "Tell me a memory I have forgotten.", "set": 2},
    {"type": "dare", "text": "Kiss three of my favorite things about me.", "set": 2},
    {"type": "dare", "text": "Cook or make something for me in 10 minutes.", "set": 2},
    {"type": "dare", "text": "Describe our future home in detail.", "set": 2},
]


@app.on_event("startup")
async def on_startup():
    # Indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.couples.create_index("id", unique=True)
    await db.couples.create_index("invite_code", unique=True)
    await db.decks.create_index("slug", unique=True)
    await db.decks.create_index("id", unique=True)
    await db.cards.create_index("id", unique=True)
    await db.cards.create_index("qr_code_id")
    await db.unlock_codes.create_index("code", unique=True)
    await db.subscriptions.create_index("user_id")
    await db.activities.create_index("user_id")

    # Payment collections
    await db.payment_transactions.create_index("session_id")
    await db.payment_transactions.create_index("user_id")
    await db.app_settings.create_index("key", unique=True)
    await db.products.create_index("id", unique=True)
    await db.products.create_index("category")
    await db.orders.create_index("id", unique=True)
    await db.orders.create_index("user_id")
    await db.love_tasks.create_index("id", unique=True)
    await db.task_assignments.create_index("id", unique=True)
    await db.task_assignments.create_index("user_id")
    await db.notebook_entries.create_index("couple_id")
    await db.calendar_events.create_index("couple_id")
    await db.chat_messages.create_index("couple_id")
    await db.chat_messages.create_index("created_at")
    await db.learning_playlists.create_index("id", unique=True)
    await db.notifications.create_index("user_id")

    # Seed love tasks
    if await db.love_tasks.count_documents({}) == 0:
        task_seed = [
            {
                "title": "Candlelight Dinner Together",
                "description": "A slow, intentional dinner with no phones.",
                "category": "romantic", "estimated_minutes": 90,
                "steps": [
                    {"title": "Set up candles and music", "partner_a_instruction": "Pick the playlist and light the candles.", "partner_b_instruction": "Set the table with your nicest plates."},
                    {"title": "Prepare or order food", "partner_a_instruction": "Choose a shared favourite.", "partner_b_instruction": "Plate it beautifully."},
                    {"title": "Feed each other one bite", "partner_a_instruction": "Offer the first bite slowly.", "partner_b_instruction": "Receive with eye contact."},
                    {"title": "One slow dance", "partner_a_instruction": "Lead the dance gently.", "partner_b_instruction": "Follow, close your eyes midway."},
                ],
            },
            {
                "title": "Sunrise Walk",
                "description": "A quiet walk together before the day starts.",
                "category": "playful", "estimated_minutes": 30,
                "steps": [
                    {"title": "Pick a nearby spot", "partner_a_instruction": "Choose the route.", "partner_b_instruction": "Pick the pace."},
                    {"title": "Walk in silence for 5 min", "partner_a_instruction": "Hold their hand.", "partner_b_instruction": "Notice 3 things you're grateful for."},
                    {"title": "Share one thing you appreciate", "partner_a_instruction": "Go first.", "partner_b_instruction": "Listen, then share."},
                ],
            },
            {
                "title": "Memory Lane Evening",
                "description": "Look through photos and relive your favourite moments.",
                "category": "intimate", "estimated_minutes": 45,
                "steps": [
                    {"title": "Pick 5 photos each", "partner_a_instruction": "Choose photos they may have forgotten.", "partner_b_instruction": "Choose photos you're proud of."},
                    {"title": "Tell the story behind each", "partner_a_instruction": "Describe what you felt.", "partner_b_instruction": "Add details they missed."},
                    {"title": "Plan one new memory this month", "partner_a_instruction": "Propose the idea.", "partner_b_instruction": "Commit to a date."},
                ],
            },
            {
                "title": "Silent Breakfast",
                "description": "A 20-minute breakfast with eye contact only.",
                "category": "romantic", "estimated_minutes": 20,
                "steps": [
                    {"title": "Prepare breakfast together", "partner_a_instruction": "Handle the drinks.", "partner_b_instruction": "Handle the food."},
                    {"title": "Eat in silence, with eye contact", "partner_a_instruction": "Smile often.", "partner_b_instruction": "Hold their hand across the table."},
                    {"title": "End with one kind sentence", "partner_a_instruction": "Start with 'What I love…'", "partner_b_instruction": "Respond with 'And I love…'"},
                ],
            },
            {
                "title": "Music Exchange",
                "description": "Swap 5-song playlists and listen together.",
                "category": "playful", "estimated_minutes": 40,
                "steps": [
                    {"title": "Make your 5-song list", "partner_a_instruction": "Pick songs that remind you of them.", "partner_b_instruction": "Pick songs you want them to hear."},
                    {"title": "Listen together", "partner_a_instruction": "Share memory behind each.", "partner_b_instruction": "Name one emotion per song."},
                    {"title": "Save the combined list", "partner_a_instruction": "Name the playlist.", "partner_b_instruction": "Star your favourite."},
                ],
            },
        ]
        for t in task_seed:
            await db.love_tasks.insert_one({
                "id": str(uuid.uuid4()),
                "title": t["title"], "description": t["description"], "category": t["category"],
                "estimated_minutes": t["estimated_minutes"], "media_url": "", "is_active": True,
                "steps": [{"id": str(uuid.uuid4()), **s} for s in t["steps"]],
                "created_at": now_utc().isoformat(),
            })
        logger.info("Seeded love tasks.")

    # Seed learning playlists
    if await db.learning_playlists.count_documents({}) == 0:
        lp_seed = [
            {"title": "Couple Yoga Flow", "description": "Gentle 20-minute partner yoga routine.", "category": "yoga", "youtube_url": "https://www.youtube.com/playlist?list=PLYYyfU48f-e_qL-7q5RzXpY-CJt3y56ws",
             "thumbnail_url": "https://images.unsplash.com/photo-1545389336-cf090694435e?auto=format&fit=crop&w=600&q=80"},
            {"title": "Partner Dance Basics", "description": "Learn a simple slow dance together.", "category": "dance", "youtube_url": "https://www.youtube.com/results?search_query=couple+dance+for+beginners",
             "thumbnail_url": "https://images.unsplash.com/photo-1519125323398-675f0ddb6308?auto=format&fit=crop&w=600&q=80"},
            {"title": "Couple Workout 15-min", "description": "Bodyweight routine you can do at home.", "category": "fitness", "youtube_url": "https://www.youtube.com/results?search_query=couple+workout+at+home",
             "thumbnail_url": "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=600&q=80"},
            {"title": "Breathwork & Presence", "description": "Guided breathwork for couples.", "category": "wellness", "youtube_url": "https://www.youtube.com/results?search_query=couple+breathwork",
             "thumbnail_url": "https://images.unsplash.com/photo-1599447421416-3414500d18a5?auto=format&fit=crop&w=600&q=80"},
        ]
        for p in lp_seed:
            await db.learning_playlists.insert_one({"id": str(uuid.uuid4()), **p, "is_active": True, "created_at": now_utc().isoformat()})
        logger.info("Seeded learning playlists.")

    # Seed demo couple (Partner A + Partner B, pre-linked) with password Admin@1a
    a = await db.users.find_one({"email": DEMO_A_EMAIL})
    if await db.products.count_documents({}) == 0:
        store_seed = [
            # Decks — digital codes linked to existing decks
            {"name": "Blooming Deck · Physical", "category": "decks", "description": "Starter physical deck with 20 cards to nurture emotional bonding.", "price_inr": 799, "deck_slug": "blooming",
             "image_url": "https://images.pexels.com/photos/7723477/pexels-photo-7723477.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
            {"name": "Romance Deck · Physical", "category": "decks", "description": "40 cards for deeper romantic rituals, includes digital unlock.", "price_inr": 1199, "deck_slug": "romance",
             "image_url": "https://images.unsplash.com/photo-1774814318335-2862c91a8bd4?auto=format&fit=crop&w=800&q=80"},
            {"name": "Passion Deck · Physical", "category": "decks", "description": "Tasteful invitations for guided intimacy, 40 cards.", "price_inr": 1499, "deck_slug": "passion", "is_premium": True,
             "image_url": "https://images.unsplash.com/photo-1614992528406-ea2dd88ea7bc?auto=format&fit=crop&w=800&q=80"},
            {"name": "Kamasutra Deck · Premium", "category": "decks", "description": "Premium mindful intimacy experiences, 60 cards + silk pouch.", "price_inr": 2499, "deck_slug": "kamasutra", "is_premium": True,
             "image_url": "https://images.unsplash.com/photo-1647104568641-bd427704384c?auto=format&fit=crop&w=800&q=80"},
            # Gifts
            {"name": "Keepsake Love Note", "category": "gifts", "description": "A handwritten note on cotton paper. Add your message.", "price_inr": 499, "customizable": True,
             "image_url": "https://images.unsplash.com/photo-1516981879613-9f5da904015f?auto=format&fit=crop&w=800&q=80"},
            {"name": "Ritual Couple Kit", "category": "gifts", "description": "Curated set: two stemless glasses, coaster, ritual card.", "price_inr": 2199,
             "image_url": "https://images.unsplash.com/photo-1544510806-dd8835a68c66?auto=format&fit=crop&w=800&q=80"},
            {"name": "Anniversary Box", "category": "gifts", "description": "Anniversary hamper with candle, oil, and date-night prompts.", "price_inr": 2999, "customizable": True,
             "image_url": "https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=800&q=80"},
            {"name": "Handwritten Card Set", "category": "gifts", "description": "Set of 5 handwritten gratitude cards.", "price_inr": 399, "customizable": True,
             "image_url": "https://images.unsplash.com/photo-1549301858-bdaf71a8e097?auto=format&fit=crop&w=800&q=80"},
            # Wellness
            {"name": "Rose & Sandalwood Candle", "category": "wellness", "description": "12-hour soy candle for slow, intentional evenings.", "price_inr": 899,
             "image_url": "https://images.unsplash.com/photo-1601295928700-2d1d5a45bea9?auto=format&fit=crop&w=800&q=80"},
            {"name": "Jasmine Massage Oil", "category": "wellness", "description": "100ml cold-pressed oil with essential jasmine.", "price_inr": 649,
             "image_url": "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80"},
            {"name": "Herbal Wellness Tea", "category": "wellness", "description": "Calming chamomile + rose blend, 30 servings.", "price_inr": 549,
             "image_url": "https://images.unsplash.com/photo-1597318985067-e50d2b8a16d6?auto=format&fit=crop&w=800&q=80"},
            {"name": "Breathwork Journal", "category": "wellness", "description": "30-day guided breathwork journal for couples.", "price_inr": 749,
             "image_url": "https://images.unsplash.com/photo-1544816565-aa8c1166648f?auto=format&fit=crop&w=800&q=80"},
        ]
        for i, s in enumerate(store_seed):
            doc = {
                "id": str(uuid.uuid4()),
                "name": s["name"],
                "category": s["category"],
                "description": s["description"],
                "price_inr": float(s["price_inr"]),
                "image_url": s.get("image_url", ""),
                "is_active": True,
                "stock": 100,
                "is_premium": s.get("is_premium", False),
                "is_featured": i < 4,  # feature the first 4 seeded products
                "customizable": s.get("customizable", False),
                "deck_slug": s.get("deck_slug"),
                "vendor_id": "kamoraa",
                "created_at": now_utc().isoformat(),
            }
            await db.products.insert_one(doc)
        logger.info("Seeded store products.")

    # Seed sample articles for Learning Hub
    if await db.articles.count_documents({}) == 0:
        article_seed = [
            {
                "title": "5 Rituals That Bring Couples Closer",
                "excerpt": "Micro habits that compound into deep intimacy over time.",
                "category": "relationship",
                "cover_image_url": "https://images.unsplash.com/photo-1499933374294-4584851497cc?auto=format&fit=crop&w=800&q=80",
                "tags": ["intimacy", "rituals", "habits"],
                "read_minutes": 4,
                "content": (
                    "Great relationships aren't built on grand gestures. They're built on small, "
                    "consistent rituals. Here are five to start this week.\n\n"
                    "1. **Morning check-in (2 minutes).** Ask: 'What do you need from me today?'\n"
                    "2. **Screens-off dinner.** Even three times a week creates real presence.\n"
                    "3. **The 6-second kiss.** Long enough to shift your nervous system.\n"
                    "4. **Weekly appreciation.** Share one specific thing you loved this week.\n"
                    "5. **A shared closing.** Read, breathe, or stretch together for 5 minutes."
                ),
            },
            {
                "title": "How To Have Better Conversations About Intimacy",
                "excerpt": "Language for the topics that are hardest to bring up.",
                "category": "intimacy",
                "cover_image_url": "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80",
                "tags": ["communication", "intimacy"],
                "read_minutes": 6,
                "content": (
                    "The words we use matter. Try starting with a 'soft startup':\n\n"
                    "- *'I love it when we…'* opens the door with appreciation.\n"
                    "- *'I've been curious about…'* is playful without pressure.\n"
                    "- *'What feels safe for you tonight?'* invites collaboration.\n\n"
                    "Avoid *'you always'* or *'you never'*. Speak to your experience, "
                    "not their assumed intent."
                ),
            },
            {
                "title": "Couple Breathwork: A 10-Minute Guide",
                "excerpt": "Sync your breathing to sync your bodies.",
                "category": "wellness",
                "cover_image_url": "https://images.unsplash.com/photo-1517086822157-2b0358e7684a?auto=format&fit=crop&w=800&q=80",
                "tags": ["breathwork", "wellness", "calm"],
                "read_minutes": 5,
                "content": (
                    "Sit facing each other, knees touching. Place a hand on your partner's chest.\n\n"
                    "**Minute 1-2:** Notice their rhythm. Don't change yours.\n"
                    "**Minute 3-6:** Match inhale for inhale.\n"
                    "**Minute 7-10:** Extend the exhale to twice the length of the inhale.\n\n"
                    "End with a slow, silent hug."
                ),
            },
        ]
        for a in article_seed:
            doc = {"id": str(uuid.uuid4()), **a, "is_active": True, "created_at": now_utc().isoformat()}
            await db.articles.insert_one(doc)
        logger.info("Seeded articles.")

    # Seed a welcome coupon
    if await db.coupons.count_documents({}) == 0:
        await db.coupons.insert_one({
            "id": str(uuid.uuid4()),
            "code": "LOVE10",
            "discount_type": "percent",
            "discount_value": 10.0,
            "min_order_inr": 500.0,
            "max_discount_inr": 300.0,
            "is_active": True,
            "usage_limit": None,
            "used_count": 0,
            "expires_at": None,
            "note": "Welcome 10% off — up to ₹300",
            "created_at": now_utc().isoformat(),
        })
        logger.info("Seeded welcome coupon LOVE10.")

    # Seed demo couple (Partner A + Partner B, pre-linked) with password Admin@1a
    a = await db.users.find_one({"email": DEMO_A_EMAIL})
    b = await db.users.find_one({"email": DEMO_B_EMAIL})
    if not a or not b:
        couple_id = str(uuid.uuid4())
        invite_code = gen_code(6)
        if not a:
            a_id = str(uuid.uuid4())
            await db.users.insert_one({
                "id": a_id, "name": "Partner A", "email": DEMO_A_EMAIL,
                "password_hash": hash_password(DEMO_PASSWORD), "role": "partner_a",
                "couple_id": couple_id, "subscription_tier": "free",
                "preferences": {"fav_food": "", "fav_color": "", "comfort_zones": [], "important_dates": []},
                "theme": "system", "created_at": now_utc().isoformat(),
            })
        else:
            a_id = a["id"]; await db.users.update_one({"id": a_id}, {"$set": {"couple_id": couple_id, "role": "partner_a"}})
        if not b:
            b_id = str(uuid.uuid4())
            await db.users.insert_one({
                "id": b_id, "name": "Partner B", "email": DEMO_B_EMAIL,
                "password_hash": hash_password(DEMO_PASSWORD), "role": "partner_b",
                "couple_id": couple_id, "subscription_tier": "free",
                "preferences": {"fav_food": "", "fav_color": "", "comfort_zones": [], "important_dates": []},
                "theme": "system", "created_at": now_utc().isoformat(),
            })
        else:
            b_id = b["id"]; await db.users.update_one({"id": b_id}, {"$set": {"couple_id": couple_id, "role": "partner_b"}})
        if not await db.couples.find_one({"id": couple_id}):
            await db.couples.insert_one({
                "id": couple_id, "partner_a_id": a_id, "partner_b_id": b_id,
                "invite_code": invite_code, "linked_at": now_utc().isoformat(),
                "created_at": now_utc().isoformat(),
            })
        logger.info("Seeded demo couple (Partner A + Partner B).")

    # Seed admin
    existing = await db.users.find_one({"email": ADMIN_EMAIL})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "name": "Admin",
            "email": ADMIN_EMAIL,
            "password_hash": hash_password(ADMIN_PASSWORD),
            "role": "admin",
            "couple_id": None,
            "subscription_tier": "premium",
            "preferences": {"fav_food": "", "fav_color": "", "comfort_zones": [], "important_dates": []},
            "theme": "dark",
            "created_at": now_utc().isoformat(),
        })
        logger.info("Seeded admin user.")
    else:
        # Ensure password is up-to-date with env
        if not verify_password(ADMIN_PASSWORD, existing.get("password_hash", "")):
            await db.users.update_one({"email": ADMIN_EMAIL}, {"$set": {"password_hash": hash_password(ADMIN_PASSWORD)}})

    # Seed decks
    for d in DECK_SEED:
        found = await db.decks.find_one({"slug": d["slug"]})
        if not found:
            deck_id = str(uuid.uuid4())
            await db.decks.insert_one({
                "id": deck_id,
                "name": d["name"],
                "slug": d["slug"],
                "description": d["description"],
                "card_count": len(CARD_SEED.get(d["slug"], [])),
                "unlock_level": d["unlock_level"],
                "is_visible": True,
                "cover_image_url": d["cover_image_url"],
                "created_at": now_utc().isoformat(),
            })
            # Seed cards
            for title, instr, a, b in CARD_SEED.get(d["slug"], []):
                await db.cards.insert_one({
                    "id": str(uuid.uuid4()),
                    "deck_id": deck_id,
                    "title": title,
                    "instruction": instr,
                    "partner_a_content": a,
                    "partner_b_content": b,
                    "media_url": "",
                    "qr_code_id": f"KMR-{d['slug'].upper()[:3]}-{uuid.uuid4().hex[:6].upper()}",
                    "is_active": True,
                    "created_at": now_utc().isoformat(),
                })

    # Seed daily feed
    if await db.daily_feed_items.count_documents({}) == 0:
        for cat, text in DAILY_FEED_SEED:
            await db.daily_feed_items.insert_one({
                "id": str(uuid.uuid4()),
                "category": cat,
                "text": text,
                "is_active": True,
            })

    # Seed T&D
    if await db.tnd_questions.count_documents({}) == 0:
        for q in TND_SEED:
            await db.tnd_questions.insert_one({"id": str(uuid.uuid4()), **q, "is_active": True})

    # Seed 3 unlock codes for Romance
    romance = await db.decks.find_one({"slug": "romance"})
    if romance and await db.unlock_codes.count_documents({"deck_id": romance["id"]}) == 0:
        for _ in range(3):
            await db.unlock_codes.insert_one({
                "id": str(uuid.uuid4()),
                "code": gen_code(8),
                "deck_id": romance["id"],
                "is_used": False,
                "used_by_user_id": None,
                "created_at": now_utc().isoformat(),
            })

    logger.info("Seed complete.")


@app.on_event("shutdown")
async def on_shutdown():
    client.close()


# -------- Auth Routes --------
@api.post("/auth/signup")
async def signup(body: SignupIn, response: Response):
    email = body.email.lower()
    exists = await db.users.find_one({"email": email})
    if exists:
        raise HTTPException(status_code=400, detail="Email already registered")
    uid = str(uuid.uuid4())
    user = {
        "id": uid,
        "name": body.name,
        "email": email,
        "password_hash": hash_password(body.password),
        "role": body.role,
        "couple_id": None,
        "subscription_tier": "free",
        "preferences": {"fav_food": "", "fav_color": "", "comfort_zones": [], "important_dates": []},
        "theme": "system",
        "created_at": now_utc().isoformat(),
    }
    await db.users.insert_one(user)
    token = create_token(uid, email, body.role)
    response.set_cookie("access_token", token, httponly=True, samesite="lax", max_age=604800, path="/")
    return {"token": token, "user": sanitize({**user})}


@api.post("/auth/login")
async def login(body: LoginIn, response: Response):
    email = body.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if user.get("role") == "admin":
        raise HTTPException(status_code=403, detail="Use admin login")
    token = create_token(user["id"], email, user["role"])
    response.set_cookie("access_token", token, httponly=True, samesite="lax", max_age=604800, path="/")
    return {"token": token, "user": sanitize({**user})}


@api.post("/auth/admin-login")
async def admin_login(body: AdminLoginIn, response: Response):
    # Accept either username "Admin" or the admin email
    user = None
    if body.username.lower() == "admin":
        user = await db.users.find_one({"email": ADMIN_EMAIL})
    else:
        user = await db.users.find_one({"email": body.username.lower()})
    if not user or user.get("role") != "admin" or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid admin credentials")
    token = create_token(user["id"], user["email"], "admin")
    response.set_cookie("access_token", token, httponly=True, samesite="lax", max_age=604800, path="/")
    return {"token": token, "user": sanitize({**user})}


@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return {"user": user}


@api.patch("/auth/me")
async def update_me(body: UpdateProfileIn, user: dict = Depends(get_current_user)):
    update: dict = {}
    if body.name is not None:
        update["name"] = body.name
    if body.preferences is not None:
        update["preferences"] = body.preferences.dict()
    if body.theme is not None:
        update["theme"] = body.theme
    if body.energy_role is not None:
        update["energy_role"] = body.energy_role
    if update:
        await db.users.update_one({"id": user["id"]}, {"$set": update})
    new_user = await db.users.find_one({"id": user["id"]})
    return {"user": sanitize(new_user)}


# -------- Couple Routes --------
@api.post("/couples/invite")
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
        "id": cid,
        "partner_a_id": user["id"],
        "partner_b_id": None,
        "invite_code": code,
        "linked_at": None,
        "created_at": now_utc().isoformat(),
    })
    await db.users.update_one({"id": user["id"]}, {"$set": {"couple_id": cid}})
    return {"invite_code": code, "couple_id": cid}


@api.post("/couples/link")
async def link_partner(body: LinkPartnerIn, user: dict = Depends(get_current_user)):
    couple = await db.couples.find_one({"invite_code": body.invite_code.upper()})
    if not couple:
        raise HTTPException(status_code=404, detail="Invalid invite code")
    if couple["partner_a_id"] == user["id"]:
        raise HTTPException(status_code=400, detail="You cannot link to yourself")
    if couple.get("partner_b_id"):
        raise HTTPException(status_code=400, detail="This couple is already linked")
    # Assign partner_b role
    new_role = "partner_b" if user["role"] != "partner_b" else "partner_b"
    await db.couples.update_one({"id": couple["id"]}, {"$set": {
        "partner_b_id": user["id"],
        "linked_at": now_utc().isoformat(),
    }})
    await db.users.update_one({"id": user["id"]}, {"$set": {"couple_id": couple["id"], "role": new_role}})
    await db.users.update_one({"id": couple["partner_a_id"]}, {"$set": {"role": "partner_a"}})
    return {"ok": True, "couple_id": couple["id"]}


@api.get("/couples/me")
async def my_couple(user: dict = Depends(get_current_user)):
    if not user.get("couple_id"):
        return {"couple": None, "partner": None}
    couple = await db.couples.find_one({"id": user["couple_id"]})
    partner_id = couple.get("partner_b_id") if user["id"] == couple.get("partner_a_id") else couple.get("partner_a_id")
    partner = None
    if partner_id:
        p = await db.users.find_one({"id": partner_id})
        if p:
            partner = {"id": p["id"], "name": p["name"], "role": p.get("role")}
    couple = sanitize(couple)
    return {"couple": couple, "partner": partner}


# -------- Decks & Cards --------
def _user_unlock_level(user: dict) -> int:
    # Free=0 (blooming). pro_love / legacy monthly,yearly unlock level 2 (blooming + romance).
    # unlimited_love / kamasutra add-on / legacy premium unlock level 3 (all decks).
    tier = user.get("subscription_tier", "free")
    unlocked_addon = user.get("kamasutra_unlocked", False)
    if unlocked_addon or tier in ("premium", "unlimited_love"):
        return 3
    if tier in ("monthly", "yearly", "pro_love"):
        return 2
    return 0


async def _user_unlocked_deck_ids(user: dict) -> set:
    ids = set(user.get("unlocked_deck_ids", []) or [])
    return ids


@api.get("/decks")
async def list_decks(user: dict = Depends(get_current_user)):
    cursor = db.decks.find({"is_visible": True}).sort("unlock_level", 1)
    decks = []
    lvl = _user_unlock_level(user)
    unlocked_ids = await _user_unlocked_deck_ids(user)
    async for d in cursor:
        d = sanitize(d)
        is_unlocked = d["unlock_level"] <= lvl or d["id"] in unlocked_ids
        d["is_unlocked"] = is_unlocked
        decks.append(d)
    return {"decks": decks}


@api.get("/decks/{slug}")
async def get_deck(slug: str, user: dict = Depends(get_current_user)):
    deck = await db.decks.find_one({"slug": slug})
    if not deck:
        raise HTTPException(status_code=404, detail="Deck not found")
    lvl = _user_unlock_level(user)
    unlocked_ids = await _user_unlocked_deck_ids(user)
    is_unlocked = deck["unlock_level"] <= lvl or deck["id"] in unlocked_ids
    cards = []
    if is_unlocked:
        async for c in db.cards.find({"deck_id": deck["id"], "is_active": True}):
            cards.append(sanitize(c))
    deck = sanitize(deck)
    deck["is_unlocked"] = is_unlocked
    deck["cards"] = cards
    return {"deck": deck}


@api.get("/cards/qr/{qr_code_id}")
async def resolve_qr(qr_code_id: str, user: dict = Depends(get_current_user)):
    card = await db.cards.find_one({"qr_code_id": qr_code_id, "is_active": True})
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    deck = await db.decks.find_one({"id": card["deck_id"]})
    lvl = _user_unlock_level(user)
    unlocked_ids = await _user_unlocked_deck_ids(user)
    is_unlocked = deck["unlock_level"] <= lvl or deck["id"] in unlocked_ids
    role = user.get("role", "partner_a")
    role_content = card["partner_a_content"] if role != "partner_b" else card["partner_b_content"]
    return {
        "card": {
            "id": card["id"],
            "title": card["title"],
            "instruction": card["instruction"],
            "role_content": role_content,
            "role": role,
            "deck_slug": deck["slug"],
            "deck_name": deck["name"],
            "is_unlocked": is_unlocked,
        }
    }


@api.get("/cards/{card_id}")
async def get_card(card_id: str, user: dict = Depends(get_current_user)):
    card = await db.cards.find_one({"id": card_id})
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    return {"card": sanitize(card)}


# -------- Activities / Daily limit --------
DAILY_LIMIT_FREE = 5


async def _today_played_count(user_id: str) -> int:
    start = datetime.combine(now_utc().date(), datetime.min.time(), tzinfo=timezone.utc).isoformat()
    return await db.activities.count_documents({
        "user_id": user_id,
        "action": {"$in": ["played", "done"]},
        "timestamp": {"$gte": start},
    })


@api.get("/activities/today")
async def activities_today(user: dict = Depends(get_current_user)):
    count = await _today_played_count(user["id"])
    tier = user.get("subscription_tier", "free")
    limit = None if tier != "free" else DAILY_LIMIT_FREE
    remaining = None if limit is None else max(0, limit - count)
    return {"played_today": count, "limit": limit, "remaining": remaining}


@api.post("/activities")
async def log_activity(body: ActivityIn, user: dict = Depends(get_current_user)):
    if body.action in ("played", "done") and user.get("subscription_tier", "free") == "free":
        count = await _today_played_count(user["id"])
        if count >= DAILY_LIMIT_FREE:
            raise HTTPException(status_code=402, detail="Daily limit reached. Upgrade for unlimited.")
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "card_id": body.card_id,
        "action": body.action,
        "timestamp": now_utc().isoformat(),
    }
    await db.activities.insert_one(doc)
    return {"activity": sanitize(doc)}


@api.get("/activities/recent")
async def recent_activity(user: dict = Depends(get_current_user)):
    items = []
    async for a in db.activities.find({"user_id": user["id"]}).sort("timestamp", -1).limit(10):
        items.append(sanitize(a))
    return {"activities": items}


# -------- Daily Feed --------
@api.get("/daily-feed")
async def daily_feed(user: dict = Depends(get_current_user)):
    items = []
    async for i in db.daily_feed_items.find({"is_active": True}):
        items.append(sanitize(i))
    # Deterministic pick by date + user; ensure partner gets a different one
    day_seed = int(now_utc().strftime("%Y%m%d"))
    rnd = random.Random(day_seed + sum(ord(c) for c in user["id"][:8]))
    today_item = rnd.choice(items) if items else None
    partner_item = None
    cid = user.get("couple_id")
    if cid and items:
        couple = await db.couples.find_one({"id": cid})
        if couple:
            partner_id = couple.get("partner_b_id") if user["id"] == couple.get("partner_a_id") else couple.get("partner_a_id")
            if partner_id:
                rnd_p = random.Random(day_seed + sum(ord(c) for c in partner_id[:8]))
                partner_item = rnd_p.choice(items)
                # Ensure different from today_item if we have at least 2 items
                if today_item and partner_item and partner_item.get("id") == today_item.get("id") and len(items) > 1:
                    rest = [x for x in items if x.get("id") != today_item.get("id")]
                    partner_item = rnd_p.choice(rest)
    return {"today": today_item, "partner_today": partner_item, "feed": items}


# -------- Unlock codes --------
@api.post("/unlock/redeem")
async def redeem_unlock(body: RedeemCodeIn, user: dict = Depends(get_current_user)):
    code = await db.unlock_codes.find_one({"code": body.code.upper()})
    if not code:
        raise HTTPException(status_code=404, detail="Invalid code")
    if code.get("is_used"):
        raise HTTPException(status_code=400, detail="Code already used")
    deck = await db.decks.find_one({"id": code["deck_id"]})
    await db.unlock_codes.update_one({"id": code["id"]}, {"$set": {"is_used": True, "used_by_user_id": user["id"], "used_at": now_utc().isoformat()}})
    unlocked = set(user.get("unlocked_deck_ids", []) or [])
    unlocked.add(deck["id"])
    await db.users.update_one({"id": user["id"]}, {"$set": {"unlocked_deck_ids": list(unlocked)}})
    return {"ok": True, "deck": sanitize(deck)}


# -------- Subscription (mock) --------
PLAN_PRICING = {
    "monthly": 399, "yearly": 3499, "kamasutra": 999,
    "pro_love_monthly": 199, "pro_love_yearly": 1799,
    "unlimited_love_monthly": 399, "unlimited_love_yearly": 3499,
}
PLAN_DAYS = {
    "monthly": 30, "yearly": 365, "kamasutra": 365,
    "pro_love_monthly": 30, "pro_love_yearly": 365,
    "unlimited_love_monthly": 30, "unlimited_love_yearly": 365,
}
PLAN_TIER = {
    "monthly": "unlimited_love", "yearly": "unlimited_love",
    "pro_love_monthly": "pro_love", "pro_love_yearly": "pro_love",
    "unlimited_love_monthly": "unlimited_love", "unlimited_love_yearly": "unlimited_love",
    "kamasutra": "kamasutra",
}


@api.get("/subscription/plans")
async def plans():
    return {
        "plans": [
            {"plan": "monthly", "label": "Monthly", "price_inr": 399, "duration_days": 30, "benefits": ["Unlimited cards/day", "Romance + Passion decks", "All games"]},
            {"plan": "yearly", "label": "Yearly", "price_inr": 3499, "duration_days": 365, "benefits": ["Everything in Monthly", "15% savings", "Early access to new decks"], "highlight": True},
            {"plan": "kamasutra", "label": "Kamasutra Add-on", "price_inr": 999, "duration_days": 365, "benefits": ["Premium Kamasutra deck", "Lifetime access on this device"]},
        ]
    }


@api.get("/subscription/plans-v2")
async def plans_v2():
    def savings(monthly: int, yearly: int) -> int:
        if monthly <= 0:
            return 0
        return max(0, int(round((1 - (yearly / (monthly * 12))) * 100)))

    return {
        "tiers": [
            {
                "tier": "free_love",
                "label": "Free Love",
                "is_free": True,
                "tagline": "Start your journey together",
                "features": [
                    "Scan physical cards",
                    "3 Truth & Dare per day",
                    "Story game locked",
                ],
                "pricing": {"monthly": {"price_inr": 0, "price_usd": 0}, "yearly": {"price_inr": 0, "price_usd": 0}},
            },
            {
                "tier": "pro_love",
                "label": "Pro Love",
                "tagline": "Go deeper with shuffle + curated decks",
                "features": [
                    "All Free Love features",
                    "Shuffle digital deck",
                    "Blooming + Romance unlocked",
                    "Unlimited Truth & Dare",
                ],
                "pricing": {
                    "monthly": {"price_inr": 199, "price_usd": 2.49, "plan": "pro_love_monthly"},
                    "yearly": {"price_inr": 1799, "price_usd": 21.99, "plan": "pro_love_yearly"},
                    "savings_pct": savings(199, 1799),
                },
            },
            {
                "tier": "unlimited_love",
                "label": "Unlimited Love",
                "tagline": "Every deck, every experience, unlocked",
                "highlight": True,
                "features": [
                    "All Pro Love features",
                    "All decks unlocked",
                    "Unlimited shuffle",
                    "All games unlocked",
                    "Kamasutra included",
                    "Future decks included",
                ],
                "pricing": {
                    "monthly": {"price_inr": 399, "price_usd": 4.99, "plan": "unlimited_love_monthly"},
                    "yearly": {"price_inr": 3499, "price_usd": 42.99, "plan": "unlimited_love_yearly"},
                    "savings_pct": savings(399, 3499),
                },
            },
            {
                "tier": "kamasutra",
                "label": "Kamasutra Add-on",
                "is_addon": True,
                "tagline": "One-time unlock of the premium Kamasutra deck",
                "features": ["Premium Kamasutra deck", "Lifetime unlock on this account"],
                "pricing": {
                    "onetime": {"price_inr": 999, "price_usd": 11.99, "plan": "kamasutra"},
                },
            },
        ]
    }


@api.post("/subscription/mock-purchase")
async def mock_purchase(body: SubscribeIn, user: dict = Depends(get_current_user)):
    price = PLAN_PRICING[body.plan]
    start = now_utc()
    days = PLAN_DAYS[body.plan]
    end = start + timedelta(days=days)
    if body.plan == "kamasutra":
        tier = user.get("subscription_tier", "free")
    else:
        tier = PLAN_TIER[body.plan]
    sub = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "plan": body.plan,
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "is_active": True,
        "price_inr": price,
    }
    await db.subscriptions.insert_one(sub)
    if body.plan == "kamasutra":
        await db.users.update_one({"id": user["id"]}, {"$set": {"kamasutra_unlocked": True}})
    else:
        await db.users.update_one({"id": user["id"]}, {"$set": {"subscription_tier": tier}})
    return {"ok": True, "subscription": sanitize(sub)}


@api.get("/subscription/me")
async def my_sub(user: dict = Depends(get_current_user)):
    items = []
    async for s in db.subscriptions.find({"user_id": user["id"], "is_active": True}).sort("start_date", -1):
        items.append(sanitize(s))
    return {"tier": user.get("subscription_tier", "free"), "kamasutra_unlocked": user.get("kamasutra_unlocked", False), "subscriptions": items}


# -------- Payment helpers --------
PLAN_CURRENCY_USD = {
    "monthly": 4.99, "yearly": 42.99, "kamasutra": 11.99,
    "pro_love_monthly": 2.49, "pro_love_yearly": 21.99,
    "unlimited_love_monthly": 4.99, "unlimited_love_yearly": 42.99,
}


async def _get_razorpay_keys() -> dict:
    doc = await db.app_settings.find_one({"key": "razorpay"})
    if not doc:
        return {}
    return {"key_id": doc.get("key_id", ""), "key_secret": doc.get("key_secret", ""), "enabled": doc.get("enabled", False)}


async def _get_stripe_key() -> str:
    """Admin-provided key overrides env fallback."""
    doc = await db.app_settings.find_one({"key": "stripe"}) or {}
    if doc.get("enabled", True) and doc.get("api_key"):
        return str(doc.get("api_key") or "").strip()
    return STRIPE_API_KEY


async def _activate_subscription(user_id: str, plan: str, payment_id: str, provider: str, amount: float, currency: str):
    start = now_utc()
    days = PLAN_DAYS.get(plan, 30)
    end = start + timedelta(days=days)
    if plan == "kamasutra":
        tier = None  # addon doesn't change tier
    else:
        tier = PLAN_TIER.get(plan)
    sub = {
        "id": str(uuid.uuid4()), "user_id": user_id, "plan": plan,
        "start_date": start.isoformat(), "end_date": end.isoformat(),
        "is_active": True, "price_inr": PLAN_PRICING.get(plan, 0),
        "payment_id": payment_id, "provider": provider, "amount": amount, "currency": currency,
        "status": "succeeded",
    }
    await db.subscriptions.insert_one(sub)
    if plan == "kamasutra":
        await db.users.update_one({"id": user_id}, {"$set": {"kamasutra_unlocked": True}})
    else:
        await db.users.update_one({"id": user_id}, {"$set": {"subscription_tier": tier}})
    return sub


# -------- Stripe checkout --------
class StripeCheckoutIn(BaseModel):
    plan: Literal[
        "monthly", "yearly", "kamasutra",
        "pro_love_monthly", "pro_love_yearly",
        "unlimited_love_monthly", "unlimited_love_yearly",
    ]
    origin_url: str


@api.post("/subscription/stripe/checkout")
async def stripe_checkout(body: StripeCheckoutIn, request: Request, user: dict = Depends(get_current_user)):
    stripe_key = await _get_stripe_key()
    if not STRIPE_AVAILABLE or not stripe_key:
        raise HTTPException(status_code=503, detail="Stripe is not configured")
    amount = PLAN_CURRENCY_USD[body.plan]
    host = str(request.base_url).rstrip("/")
    webhook_url = f"{host}/api/webhook/stripe"
    sc = StripeCheckout(api_key=stripe_key, webhook_url=webhook_url)
    origin = body.origin_url.rstrip("/")
    success_url = f"{origin}/subscription?stripe_session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{origin}/subscription?stripe_canceled=1"
    metadata = {"user_id": user["id"], "plan": body.plan, "kind": "kamoraa_subscription"}
    req = CheckoutSessionRequest(amount=amount, currency="usd", success_url=success_url, cancel_url=cancel_url, metadata=metadata)
    session: CheckoutSessionResponse = await sc.create_checkout_session(req)
    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()), "user_id": user["id"], "provider": "stripe",
        "session_id": session.session_id, "plan": body.plan, "amount": amount, "currency": "usd",
        "status": "initiated", "payment_status": "pending", "metadata": metadata,
        "created_at": now_utc().isoformat(),
    })
    return {"session_id": session.session_id, "url": session.url}


@api.get("/subscription/stripe/status/{session_id}")
async def stripe_status(session_id: str, request: Request, user: dict = Depends(get_current_user)):
    stripe_key = await _get_stripe_key()
    if not STRIPE_AVAILABLE or not stripe_key:
        raise HTTPException(status_code=503, detail="Stripe is not configured")
    host = str(request.base_url).rstrip("/")
    sc = StripeCheckout(api_key=stripe_key, webhook_url=f"{host}/api/webhook/stripe")
    tx = await db.payment_transactions.find_one({"session_id": session_id, "user_id": user["id"]})
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    try:
        status: CheckoutStatusResponse = await sc.get_checkout_status(session_id)
    except Exception as e:
        logger.warning(f"stripe get_checkout_status failed: {e}")
        return {
            "status": tx.get("status", "initiated"),
            "payment_status": tx.get("payment_status", "pending"),
            "amount_total": int(float(tx.get("amount", 0)) * 100),
            "currency": tx.get("currency", "usd"),
        }
    already = tx.get("payment_status") == "paid"
    if status.payment_status == "paid" and not already:
        plan = tx.get("plan")
        await _activate_subscription(user["id"], plan, session_id, "stripe", float(status.amount_total) / 100.0, status.currency)
        await db.payment_transactions.update_one(
            {"session_id": session_id},
            {"$set": {"status": status.status, "payment_status": status.payment_status, "updated_at": now_utc().isoformat()}},
        )
    elif not already:
        await db.payment_transactions.update_one(
            {"session_id": session_id},
            {"$set": {"status": status.status, "payment_status": status.payment_status, "updated_at": now_utc().isoformat()}},
        )
    return {"status": status.status, "payment_status": status.payment_status, "amount_total": status.amount_total, "currency": status.currency}


@app.post("/api/webhook/stripe")
async def stripe_webhook(request: Request):
    stripe_key = await _get_stripe_key()
    if not STRIPE_AVAILABLE or not stripe_key:
        return {"ok": False}
    body = await request.body()
    sig = request.headers.get("Stripe-Signature", "")
    host = str(request.base_url).rstrip("/")
    sc = StripeCheckout(api_key=stripe_key, webhook_url=f"{host}/api/webhook/stripe")
    try:
        ev = await sc.handle_webhook(body, sig)
    except Exception:
        return {"ok": False}
    if ev and ev.payment_status == "paid" and ev.session_id:
        tx = await db.payment_transactions.find_one({"session_id": ev.session_id})
        if tx and tx.get("payment_status") != "paid":
            if tx.get("plan"):
                await _activate_subscription(tx["user_id"], tx["plan"], ev.session_id, "stripe", tx.get("amount", 0), tx.get("currency", "usd"))
            elif tx.get("kamoraa_order_id"):
                await db.orders.update_one({"id": tx["kamoraa_order_id"]}, {"$set": {"payment_status": "paid", "status": "processing", "updated_at": now_utc().isoformat()}})
                await _push_notification(tx["user_id"], "Payment received", "We're preparing your order.", kind="order", ref_id=tx["kamoraa_order_id"])
            await db.payment_transactions.update_one({"session_id": ev.session_id}, {"$set": {"payment_status": "paid", "status": "complete", "updated_at": now_utc().isoformat()}})
    return {"ok": True}


# -------- Razorpay --------
class RazorpayOrderIn(BaseModel):
    plan: Literal[
        "monthly", "yearly", "kamasutra",
        "pro_love_monthly", "pro_love_yearly",
        "unlimited_love_monthly", "unlimited_love_yearly",
    ]


class RazorpayVerifyIn(BaseModel):
    order_id: str
    payment_id: str
    signature: Optional[str] = None  # signature from Razorpay checkout


@api.get("/subscription/razorpay/config")
async def razorpay_config():
    keys = await _get_razorpay_keys()
    return {"enabled": bool(keys.get("enabled") and keys.get("key_id")), "key_id": keys.get("key_id", "")}


@api.post("/subscription/razorpay/create-order")
async def razorpay_create_order(body: RazorpayOrderIn, user: dict = Depends(get_current_user)):
    amount_inr = PLAN_PRICING[body.plan]
    amount_paise = amount_inr * 100
    keys = await _get_razorpay_keys()
    is_live = RAZORPAY_LIB and keys.get("enabled") and keys.get("key_id") and keys.get("key_secret")
    if is_live:
        try:
            cli = razorpay.Client(auth=(keys["key_id"], keys["key_secret"]))
            rp_order = cli.order.create({"amount": amount_paise, "currency": "INR", "payment_capture": 1, "notes": {"user_id": user["id"], "plan": body.plan}})
            order_id = rp_order["id"]
            mode = "live"
        except Exception as e:
            logger.warning(f"razorpay live create_order failed: {e}")
            raise HTTPException(status_code=502, detail=f"Razorpay error: {str(e)[:160]}")
    else:
        order_id = f"order_mock_{uuid.uuid4().hex[:12]}"
        mode = "mock"
    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()), "user_id": user["id"], "provider": "razorpay",
        "order_id": order_id, "plan": body.plan, "amount": amount_inr, "currency": "INR",
        "status": "initiated", "payment_status": "pending", "mode": mode,
        "created_at": now_utc().isoformat(),
    })
    return {"order_id": order_id, "amount": amount_paise, "currency": "INR", "key_id": keys.get("key_id", ""), "mode": mode, "plan": body.plan}


@api.post("/subscription/razorpay/verify")
async def razorpay_verify(body: RazorpayVerifyIn, user: dict = Depends(get_current_user)):
    tx = await db.payment_transactions.find_one({"order_id": body.order_id, "user_id": user["id"]})
    if not tx:
        raise HTTPException(status_code=404, detail="Order not found")
    if tx.get("payment_status") == "paid":
        return {"ok": True, "already": True}
    keys = await _get_razorpay_keys()
    is_live = RAZORPAY_LIB and keys.get("enabled") and keys.get("key_id") and keys.get("key_secret") and tx.get("mode") == "live"
    if is_live:
        if not body.signature:
            raise HTTPException(status_code=400, detail="Signature required")
        # Verify HMAC: hex(hmac_sha256(secret, order_id + '|' + payment_id))
        expected = hmac.new(keys["key_secret"].encode(), f"{body.order_id}|{body.payment_id}".encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, body.signature):
            raise HTTPException(status_code=400, detail="Signature verification failed")
    # Activate (mock or live)
    plan = tx["plan"]
    await _activate_subscription(user["id"], plan, body.payment_id, "razorpay", tx.get("amount", 0), "INR")
    await db.payment_transactions.update_one(
        {"order_id": body.order_id},
        {"$set": {"payment_status": "paid", "status": "complete", "payment_id": body.payment_id, "updated_at": now_utc().isoformat()}},
    )
    return {"ok": True, "mode": tx.get("mode", "mock")}


# -------- Admin: app settings (payment keys) --------
class RazorpaySettingsIn(BaseModel):
    key_id: str = ""
    key_secret: str = ""
    enabled: bool = False


class StripeSettingsIn(BaseModel):
    api_key: str = ""
    enabled: bool = True


# -------- Love Tasks --------
class TaskStepIn(BaseModel):
    title: str
    partner_a_instruction: str = ""
    partner_b_instruction: str = ""


class LoveTaskIn(BaseModel):
    title: str
    description: str
    steps: List[TaskStepIn]
    media_url: Optional[str] = ""  # e.g., youtube link
    category: str = "romantic"
    estimated_minutes: int = 30
    is_active: bool = True


class TaskAcceptIn(BaseModel):
    task_id: str
    scheduled_for: Optional[str] = None  # iso date


class TaskUpdateIn(BaseModel):
    action: Literal["complete", "skip", "reschedule"]
    scheduled_for: Optional[str] = None
    completed_step_ids: Optional[List[str]] = None


class TaskStepCheckIn(BaseModel):
    step_id: str
    done: bool


# -------- Notebook --------
class NotebookIn(BaseModel):
    title: str = ""
    body: str
    mood: Optional[str] = None
    sync_with_partner: bool = True


class NotebookUpdateIn(BaseModel):
    title: Optional[str] = None
    body: Optional[str] = None
    mood: Optional[str] = None
    sync_with_partner: Optional[bool] = None


# -------- Calendar --------
class CalendarEventIn(BaseModel):
    title: str
    date: str  # ISO date
    category: Literal["birthday", "anniversary", "date", "reminder"] = "reminder"
    note: Optional[str] = ""
    remind_days_before: int = 0
    reminder_at: Optional[str] = None  # ISO datetime (local device time)
    sync_with_partner: bool = True


class CalendarEventUpdateIn(BaseModel):
    title: Optional[str] = None
    date: Optional[str] = None
    category: Optional[Literal["birthday", "anniversary", "date", "reminder"]] = None
    note: Optional[str] = None
    remind_days_before: Optional[int] = None
    reminder_at: Optional[str] = None
    sync_with_partner: Optional[bool] = None


# -------- Chat --------
class ChatMessageIn(BaseModel):
    body: str = ""
    media_url: Optional[str] = None  # data URI ok
    media_type: Optional[Literal["image", "video"]] = None


# -------- Learning --------
class LearningPlaylistIn(BaseModel):
    title: str
    description: str = ""
    category: str = "wellness"
    youtube_url: str
    thumbnail_url: str = ""
    is_active: bool = True


# -------- Love Task endpoints --------
async def _couple_id_for(user: dict) -> Optional[str]:
    return user.get("couple_id")


@api.get("/tasks")
async def list_tasks(user: dict = Depends(get_current_user)):
    items = []
    async for t in db.love_tasks.find({"is_active": True}).sort("created_at", -1):
        items.append(sanitize(t))
    return {"tasks": items}


@api.get("/tasks/today")
async def today_task(user: dict = Depends(get_current_user)):
    # Deterministic pick per COUPLE per day so partners share the same task
    items = []
    async for t in db.love_tasks.find({"is_active": True}):
        items.append(sanitize(t))
    if not items:
        return {"task": None, "assignment": None, "partner_assignment": None}
    couple_seed_key = user.get("couple_id") or user["id"]
    seed = int(now_utc().strftime("%Y%m%d")) + sum(ord(c) for c in couple_seed_key[:8])
    rnd = random.Random(seed)
    task = rnd.choice(items)
    today_iso = now_utc().strftime("%Y-%m-%d")
    assignment = await db.task_assignments.find_one({"user_id": user["id"], "task_id": task["id"], "scheduled_for": today_iso})
    # Fetch partner assignment so the couple can sync step progress
    partner_assignment = None
    cid = user.get("couple_id")
    if cid:
        couple = await db.couples.find_one({"id": cid})
        if couple:
            partner_id = couple.get("partner_b_id") if user["id"] == couple.get("partner_a_id") else couple.get("partner_a_id")
            if partner_id:
                partner_assignment = await db.task_assignments.find_one({"user_id": partner_id, "task_id": task["id"], "scheduled_for": today_iso})
    return {
        "task": task,
        "assignment": sanitize(assignment) if assignment else None,
        "partner_assignment": sanitize(partner_assignment) if partner_assignment else None,
    }


@api.post("/tasks/accept")
async def accept_task(body: TaskAcceptIn, user: dict = Depends(get_current_user)):
    task = await db.love_tasks.find_one({"id": body.task_id, "is_active": True})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    scheduled_for = body.scheduled_for or now_utc().strftime("%Y-%m-%d")
    existing = await db.task_assignments.find_one({"user_id": user["id"], "task_id": body.task_id, "scheduled_for": scheduled_for})
    if existing:
        return {"assignment": sanitize(existing)}
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "couple_id": user.get("couple_id"),
        "task_id": body.task_id,
        "scheduled_for": scheduled_for,
        "status": "accepted",
        "completed_step_ids": [],
        "created_at": now_utc().isoformat(),
        "updated_at": now_utc().isoformat(),
    }
    await db.task_assignments.insert_one(doc)
    return {"assignment": sanitize(doc)}


@api.patch("/tasks/assignments/{assignment_id}")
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
    return {"assignment": sanitize(asg)}


@api.post("/tasks/assignments/{assignment_id}/check-step")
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
    return {"assignment": sanitize(asg)}


@api.get("/tasks/{task_id}/progress")
async def task_progress(task_id: str, date: Optional[str] = None, user: dict = Depends(get_current_user)):
    target_date = date or now_utc().strftime("%Y-%m-%d")
    task = await db.love_tasks.find_one({"id": task_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    mine = await db.task_assignments.find_one({"user_id": user["id"], "task_id": task_id, "scheduled_for": target_date})
    partner = None
    partner_info = None
    cid = user.get("couple_id")
    if cid:
        couple = await db.couples.find_one({"id": cid})
        if couple:
            partner_id = couple.get("partner_b_id") if user["id"] == couple.get("partner_a_id") else couple.get("partner_a_id")
            if partner_id:
                partner = await db.task_assignments.find_one({"user_id": partner_id, "task_id": task_id, "scheduled_for": target_date})
                p = await db.users.find_one({"id": partner_id})
                if p:
                    partner_info = {"id": p["id"], "name": p["name"], "role": p.get("role"), "energy_role": p.get("energy_role")}
    return {
        "task": sanitize(task),
        "mine": sanitize(mine) if mine else None,
        "partner": sanitize(partner) if partner else None,
        "partner_info": partner_info,
    }


@api.get("/tasks/assignments")
async def my_assignments(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"user_id": user["id"]}
    if status:
        q["status"] = status
    items = []
    async for a in db.task_assignments.find(q).sort("scheduled_for", -1).limit(50):
        task = await db.love_tasks.find_one({"id": a["task_id"]})
        items.append({**sanitize(a), "task": sanitize(task) if task else None})
    return {"assignments": items}


@api.get("/tasks/upcoming")
async def upcoming_tasks(user: dict = Depends(get_current_user)):
    today_iso = now_utc().strftime("%Y-%m-%d")
    items = []
    async for a in db.task_assignments.find({"user_id": user["id"], "status": {"$in": ["accepted", "rescheduled"]}, "scheduled_for": {"$gte": today_iso}}).sort("scheduled_for", 1).limit(10):
        task = await db.love_tasks.find_one({"id": a["task_id"]})
        items.append({**sanitize(a), "task": sanitize(task) if task else None})
    return {"upcoming": items}


# -------- Analytics --------
@api.get("/analytics/love")
async def love_analytics(user: dict = Depends(get_current_user)):
    week_start = (now_utc() - timedelta(days=7)).isoformat()
    tasks_completed = await db.task_assignments.count_documents({"user_id": user["id"], "status": "completed", "completed_at": {"$gte": week_start}})
    all_completed = await db.task_assignments.count_documents({"user_id": user["id"], "status": "completed"})
    # Active days in last 7 days (any activity)
    active_dates = set()
    async for a in db.activities.find({"user_id": user["id"], "timestamp": {"$gte": week_start}}):
        active_dates.add(a["timestamp"][:10])
    async for a in db.task_assignments.find({"user_id": user["id"], "updated_at": {"$gte": week_start}}):
        active_dates.add(a["updated_at"][:10])
    notes_count = await db.notebook_entries.count_documents({"couple_id": user.get("couple_id") or "__none__"})
    # Positive-only emotional message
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


# -------- Notebook (couple shared) --------
@api.get("/notebook")
async def list_notebook(user: dict = Depends(get_current_user)):
    cid = user.get("couple_id")
    if not cid:
        # Lone-mode: allow private-to-self entries
        items = []
        async for n in db.notebook_entries.find({"author_id": user["id"]}).sort("created_at", -1):
            items.append(sanitize(n))
        return {"entries": items}
    items = []
    async for n in db.notebook_entries.find({"couple_id": cid}).sort("created_at", -1):
        # Respect sync_with_partner: default True for legacy entries
        if n.get("sync_with_partner", True) or n.get("author_id") == user["id"]:
            items.append(sanitize(n))
    return {"entries": items}


@api.post("/notebook")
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


@api.patch("/notebook/{entry_id}")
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


@api.delete("/notebook/{entry_id}")
async def delete_notebook(entry_id: str, user: dict = Depends(get_current_user)):
    n = await db.notebook_entries.find_one({"id": entry_id})
    if not n or n.get("author_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Not yours to delete")
    await db.notebook_entries.delete_one({"id": entry_id})
    return {"ok": True}


# -------- Calendar (couple shared) --------
@api.get("/calendar")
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


@api.post("/calendar")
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


@api.patch("/calendar/{event_id}")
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


@api.delete("/calendar/{event_id}")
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
@api.get("/chat/messages")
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


@api.post("/chat/messages")
async def send_chat(body: ChatMessageIn, user: dict = Depends(get_current_user)):
    cid = user.get("couple_id")
    if not cid:
        raise HTTPException(status_code=400, detail="Link a partner first")
    if not body.body and not body.media_url:
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    # Clamp media size (base64 ~1.5MB limit)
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
    # Notify partner
    couple = await db.couples.find_one({"id": cid})
    partner_id = couple.get("partner_b_id") if couple and user["id"] == couple.get("partner_a_id") else (couple.get("partner_a_id") if couple else None)
    if partner_id:
        await _push_notification(partner_id, "New message", body.body[:80] or "Media shared", kind="chat", ref_id=doc["id"])
    return {"message": sanitize(doc)}


# -------- Learning hub --------
@api.get("/learning")
async def list_learning(user: dict = Depends(get_current_user)):
    items = []
    async for p in db.learning_playlists.find({"is_active": True}).sort("category", 1):
        items.append(sanitize(p))
    return {"playlists": items}


# -------- Notifications --------
async def _push_notification(user_id: str, title: str, body: str, kind: str = "general", ref_id: Optional[str] = None):
    doc = {
        "id": str(uuid.uuid4()), "user_id": user_id, "title": title, "body": body,
        "kind": kind, "ref_id": ref_id, "is_read": False, "created_at": now_utc().isoformat(),
    }
    await db.notifications.insert_one(doc)


@api.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    items = []
    async for n in db.notifications.find({"user_id": user["id"]}).sort("created_at", -1).limit(50):
        items.append(sanitize(n))
    unread = await db.notifications.count_documents({"user_id": user["id"], "is_read": False})
    return {"notifications": items, "unread": unread}


@api.post("/notifications/read-all")
async def read_all(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "is_read": False}, {"$set": {"is_read": True}})
    return {"ok": True}


# -------- Admin: love tasks + learning --------
@api.get("/admin/tasks")
async def admin_tasks(user: dict = Depends(require_admin)):
    items = []
    async for t in db.love_tasks.find().sort("created_at", -1):
        items.append(sanitize(t))
    return {"tasks": items}


@api.post("/admin/tasks")
async def admin_create_task(body: LoveTaskIn, user: dict = Depends(require_admin)):
    doc = {
        "id": str(uuid.uuid4()),
        **body.dict(),
        "steps": [{"id": str(uuid.uuid4()), **s.dict()} for s in body.steps],
        "created_at": now_utc().isoformat(),
    }
    # re-shape after dict: steps were dicts already from spread; fix:
    doc["steps"] = [{"id": str(uuid.uuid4()), **(s if isinstance(s, dict) else s.dict())} for s in body.steps]
    await db.love_tasks.insert_one(doc)
    return {"task": sanitize(doc)}


@api.patch("/admin/tasks/{task_id}")
async def admin_update_task(task_id: str, body: LoveTaskIn, user: dict = Depends(require_admin)):
    payload = body.dict()
    payload["steps"] = [{"id": str(uuid.uuid4()), **(s if isinstance(s, dict) else s.dict())} for s in body.steps]
    await db.love_tasks.update_one({"id": task_id}, {"$set": payload})
    t = await db.love_tasks.find_one({"id": task_id})
    return {"task": sanitize(t)}


@api.delete("/admin/tasks/{task_id}")
async def admin_delete_task(task_id: str, user: dict = Depends(require_admin)):
    await db.love_tasks.delete_one({"id": task_id})
    return {"ok": True}


@api.get("/admin/learning")
async def admin_learning(user: dict = Depends(require_admin)):
    items = []
    async for p in db.learning_playlists.find().sort("category", 1):
        items.append(sanitize(p))
    return {"playlists": items}


@api.post("/admin/learning")
async def admin_create_learning(body: LearningPlaylistIn, user: dict = Depends(require_admin)):
    doc = {"id": str(uuid.uuid4()), **body.dict(), "created_at": now_utc().isoformat()}
    await db.learning_playlists.insert_one(doc)
    return {"playlist": sanitize(doc)}


@api.patch("/admin/learning/{playlist_id}")
async def admin_update_learning(playlist_id: str, body: LearningPlaylistIn, user: dict = Depends(require_admin)):
    await db.learning_playlists.update_one({"id": playlist_id}, {"$set": body.dict()})
    p = await db.learning_playlists.find_one({"id": playlist_id})
    return {"playlist": sanitize(p)}


@api.delete("/admin/learning/{playlist_id}")
async def admin_delete_learning(playlist_id: str, user: dict = Depends(require_admin)):
    await db.learning_playlists.delete_one({"id": playlist_id})
    return {"ok": True}


# -------- Store / Products --------
PRODUCT_CATEGORIES = ["decks", "gifts", "wellness"]


class ProductIn(BaseModel):
    name: str
    category: Literal["decks", "gifts", "wellness"]
    description: str = ""
    price_inr: float
    image_url: str = ""
    is_active: bool = True
    stock: int = 100
    is_premium: bool = False
    is_featured: bool = False
    customizable: bool = False
    deck_slug: Optional[str] = None  # optional: link digital deck
    vendor_id: str = "kamoraa"  # multi-vendor ready; defaults to house vendor


class OrderItemIn(BaseModel):
    product_id: str
    quantity: int = 1
    custom_message: Optional[str] = None


class OrderCreateIn(BaseModel):
    items: List[OrderItemIn]
    shipping_address: Optional[dict] = None
    payment_method: Literal["stripe", "razorpay", "cod"] = "cod"
    coupon_code: Optional[str] = None


class OrderStatusIn(BaseModel):
    status: Literal["processing", "shipped", "delivered", "cancelled"]


@api.get("/store/products")
async def store_products(category: Optional[str] = None, user: dict = Depends(get_current_user)):
    q: dict = {"is_active": True}
    if category and category in PRODUCT_CATEGORIES:
        q["category"] = category
    items = []
    async for p in db.products.find(q).sort("category", 1):
        items.append(sanitize(p))
    return {"products": items, "categories": PRODUCT_CATEGORIES}


@api.get("/store/products/{product_id}")
async def store_product(product_id: str, user: dict = Depends(get_current_user)):
    p = await db.products.find_one({"id": product_id, "is_active": True})
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"product": sanitize(p)}


@api.post("/orders")
async def create_order(body: OrderCreateIn, user: dict = Depends(get_current_user)):
    if not body.items:
        raise HTTPException(status_code=400, detail="Cart is empty")
    # Server-side pricing + inventory check
    subtotal = 0.0
    items_full: List[dict] = []
    for it in body.items:
        p = await db.products.find_one({"id": it.product_id, "is_active": True})
        if not p:
            raise HTTPException(status_code=400, detail=f"Product unavailable: {it.product_id}")
        qty = max(1, min(int(it.quantity), 10))
        stock = int(p.get("stock", 100))
        if stock <= 0:
            raise HTTPException(status_code=400, detail=f"Out of stock: {p['name']}")
        if qty > stock:
            qty = stock
        line_total = float(p["price_inr"]) * qty
        subtotal += line_total
        items_full.append({
            "product_id": p["id"],
            "name": p["name"],
            "category": p["category"],
            "price_inr": float(p["price_inr"]),
            "quantity": qty,
            "line_total": line_total,
            "custom_message": (it.custom_message or "")[:240] if p.get("customizable") else "",
            "image_url": p.get("image_url", ""),
            "deck_slug": p.get("deck_slug"),
            "vendor_id": p.get("vendor_id", "kamoraa"),
        })
    # Optional coupon
    discount = 0.0
    coupon_applied = None
    if body.coupon_code:
        try:
            from routers.coupons import find_and_validate_coupon, _compute_discount
            coupon = await find_and_validate_coupon(body.coupon_code, subtotal)
            discount = _compute_discount(coupon, subtotal)
            coupon_applied = {
                "code": coupon["code"],
                "discount_type": coupon["discount_type"],
                "discount_value": coupon["discount_value"],
                "discount_inr": discount,
            }
            # increment used_count
            await db.coupons.update_one({"id": coupon["id"]}, {"$inc": {"used_count": 1}})
        except HTTPException:
            raise
    total = round(max(0.0, subtotal - discount), 2)
    oid = str(uuid.uuid4())
    order = {
        "id": oid,
        "user_id": user["id"],
        "items": items_full,
        "subtotal": round(subtotal, 2),
        "discount_inr": round(discount, 2),
        "coupon": coupon_applied,
        "total": total,
        "status": "processing",
        "payment_method": body.payment_method,
        "payment_status": "pending" if body.payment_method != "cod" else "cod_pending",
        "shipping_address": body.shipping_address or {},
        "created_at": now_utc().isoformat(),
        "updated_at": now_utc().isoformat(),
    }
    await db.orders.insert_one(order)
    # Decrement stock per product
    for item in items_full:
        await db.products.update_one({"id": item["product_id"]}, {"$inc": {"stock": -int(item["quantity"])}})
        # Auto-unlock digital decks
        if item.get("category") == "decks" and item.get("deck_slug"):
            deck = await db.decks.find_one({"slug": item["deck_slug"]})
            if deck:
                unlocked = set(user.get("unlocked_deck_ids", []) or [])
                unlocked.add(deck["id"])
                await db.users.update_one({"id": user["id"]}, {"$set": {"unlocked_deck_ids": list(unlocked)}})
    return {"order": sanitize(order)}


@api.get("/orders")
async def list_my_orders(user: dict = Depends(get_current_user)):
    items = []
    async for o in db.orders.find({"user_id": user["id"]}).sort("created_at", -1):
        items.append(sanitize(o))
    return {"orders": items}


@api.get("/orders/{order_id}")
async def get_my_order(order_id: str, user: dict = Depends(get_current_user)):
    o = await db.orders.find_one({"id": order_id, "user_id": user["id"]})
    if not o:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"order": sanitize(o)}


# -------- Product payments: Stripe + Razorpay --------
class OrderCheckoutIn(BaseModel):
    order_id: Optional[str] = None  # if provided, re-use existing pending order
    items: Optional[List[OrderItemIn]] = None
    shipping_address: Optional[dict] = None
    origin_url: str = ""


async def _find_or_create_order(body: OrderCheckoutIn, user: dict, payment_method: str) -> dict:
    if body.order_id:
        order = await db.orders.find_one({"id": body.order_id, "user_id": user["id"]})
        if not order:
            raise HTTPException(status_code=404, detail="Order not found")
        return order
    if not body.items:
        raise HTTPException(status_code=400, detail="Cart is empty")
    oc = OrderCreateIn(items=body.items, shipping_address=body.shipping_address or {}, payment_method=payment_method)
    resp = await create_order(oc, user)
    return resp["order"]


@api.post("/orders/stripe-checkout")
async def orders_stripe_checkout(body: OrderCheckoutIn, request: Request, user: dict = Depends(get_current_user)):
    stripe_key = await _get_stripe_key()
    if not STRIPE_AVAILABLE or not stripe_key:
        raise HTTPException(status_code=503, detail="Stripe is not configured")
    order = await _find_or_create_order(body, user, "stripe")
    total_inr = float(order.get("total", 0))
    # Convert INR → USD at ~84 INR/USD for Stripe test checkout; min $0.50
    total_usd = round(total_inr / 84.0, 2)
    if total_usd < 0.5:
        total_usd = 0.5
    host = str(request.base_url).rstrip("/")
    webhook_url = f"{host}/api/webhook/stripe"
    sc = StripeCheckout(api_key=stripe_key, webhook_url=webhook_url)
    origin = (body.origin_url or host).rstrip("/")
    success_url = f"{origin}/orders?stripe_session_id={{CHECKOUT_SESSION_ID}}&order_id={order['id']}"
    cancel_url = f"{origin}/cart?canceled=1"
    metadata = {"user_id": user["id"], "order_id": order["id"], "kind": "kamoraa_order"}
    req = CheckoutSessionRequest(amount=total_usd, currency="usd", success_url=success_url, cancel_url=cancel_url, metadata=metadata)
    session: CheckoutSessionResponse = await sc.create_checkout_session(req)
    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()), "user_id": user["id"], "provider": "stripe",
        "session_id": session.session_id, "kamoraa_order_id": order["id"],
        "amount": total_usd, "currency": "usd",
        "status": "initiated", "payment_status": "pending", "metadata": metadata,
        "created_at": now_utc().isoformat(),
    })
    return {"session_id": session.session_id, "url": session.url, "order_id": order["id"]}


@api.get("/orders/stripe-status/{session_id}")
async def orders_stripe_status(session_id: str, request: Request, user: dict = Depends(get_current_user)):
    stripe_key = await _get_stripe_key()
    if not STRIPE_AVAILABLE or not stripe_key:
        raise HTTPException(status_code=503, detail="Stripe is not configured")
    tx = await db.payment_transactions.find_one({"session_id": session_id, "user_id": user["id"]})
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    host = str(request.base_url).rstrip("/")
    sc = StripeCheckout(api_key=stripe_key, webhook_url=f"{host}/api/webhook/stripe")
    try:
        status: CheckoutStatusResponse = await sc.get_checkout_status(session_id)
    except Exception as e:
        logger.warning(f"orders stripe status failed: {e}")
        return {"status": tx.get("status", "initiated"), "payment_status": tx.get("payment_status", "pending"), "order_id": tx.get("kamoraa_order_id")}
    already = tx.get("payment_status") == "paid"
    if status.payment_status == "paid" and not already:
        oid = tx.get("kamoraa_order_id")
        if oid:
            await db.orders.update_one({"id": oid}, {"$set": {"payment_status": "paid", "status": "processing", "updated_at": now_utc().isoformat()}})
            await _push_notification(user["id"], "Payment received", "We're preparing your order.", kind="order", ref_id=oid)
        await db.payment_transactions.update_one({"session_id": session_id}, {"$set": {"payment_status": "paid", "status": "complete", "updated_at": now_utc().isoformat()}})
    elif not already:
        await db.payment_transactions.update_one({"session_id": session_id}, {"$set": {"status": status.status, "payment_status": status.payment_status, "updated_at": now_utc().isoformat()}})
    return {"status": status.status, "payment_status": status.payment_status, "order_id": tx.get("kamoraa_order_id")}


@api.post("/orders/razorpay/create-order")
async def orders_razorpay_create(body: OrderCheckoutIn, user: dict = Depends(get_current_user)):
    order = await _find_or_create_order(body, user, "razorpay")
    amount_inr = int(float(order.get("total", 0)))
    amount_paise = amount_inr * 100
    keys = await _get_razorpay_keys()
    is_live = RAZORPAY_LIB and keys.get("enabled") and keys.get("key_id") and keys.get("key_secret")
    if is_live:
        try:
            cli = razorpay.Client(auth=(keys["key_id"], keys["key_secret"]))
            rp_order = cli.order.create({"amount": amount_paise, "currency": "INR", "payment_capture": 1, "notes": {"user_id": user["id"], "order_id": order["id"]}})
            razorpay_order_id = rp_order["id"]
            mode = "live"
        except Exception as e:
            logger.warning(f"razorpay order create failed: {e}")
            raise HTTPException(status_code=502, detail=f"Razorpay error: {str(e)[:160]}")
    else:
        razorpay_order_id = f"order_mock_{uuid.uuid4().hex[:12]}"
        mode = "mock"
    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()), "user_id": user["id"], "provider": "razorpay",
        "order_id": razorpay_order_id, "kamoraa_order_id": order["id"],
        "amount": amount_inr, "currency": "INR",
        "status": "initiated", "payment_status": "pending", "mode": mode,
        "created_at": now_utc().isoformat(),
    })
    return {"order_id": razorpay_order_id, "amount": amount_paise, "currency": "INR", "key_id": keys.get("key_id", ""), "mode": mode, "kamoraa_order_id": order["id"]}


@api.post("/orders/razorpay/verify")
async def orders_razorpay_verify(body: RazorpayVerifyIn, user: dict = Depends(get_current_user)):
    tx = await db.payment_transactions.find_one({"order_id": body.order_id, "user_id": user["id"]})
    if not tx:
        raise HTTPException(status_code=404, detail="Order not found")
    if tx.get("payment_status") == "paid":
        return {"ok": True, "already": True, "kamoraa_order_id": tx.get("kamoraa_order_id")}
    keys = await _get_razorpay_keys()
    is_live = RAZORPAY_LIB and keys.get("enabled") and keys.get("key_id") and keys.get("key_secret") and tx.get("mode") == "live"
    if is_live:
        if not body.signature:
            raise HTTPException(status_code=400, detail="Signature required")
        expected = hmac.new(keys["key_secret"].encode(), f"{body.order_id}|{body.payment_id}".encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, body.signature):
            raise HTTPException(status_code=400, detail="Signature verification failed")
    oid = tx.get("kamoraa_order_id")
    if oid:
        await db.orders.update_one({"id": oid}, {"$set": {"payment_status": "paid", "status": "processing", "updated_at": now_utc().isoformat()}})
        await _push_notification(user["id"], "Payment received", "We're preparing your order.", kind="order", ref_id=oid)
    await db.payment_transactions.update_one({"order_id": body.order_id}, {"$set": {"payment_status": "paid", "status": "complete", "payment_id": body.payment_id, "updated_at": now_utc().isoformat()}})
    return {"ok": True, "mode": tx.get("mode", "mock"), "kamoraa_order_id": oid}


# -------- Themes --------
THEME_DEFS = [
    {"key": "light_premium", "name": "Light Premium", "description": "Warm cream with burgundy + gold (default)"},
    {"key": "dark_elegant", "name": "Dark Elegant", "description": "Deep night with champagne gold"},
    {"key": "romantic", "name": "Romantic", "description": "Soft blush pink with rose accents"},
    {"key": "minimal", "name": "Minimal Modern", "description": "Crisp neutrals with subtle ink"},
]


async def _get_theme_settings() -> dict:
    doc = await db.app_settings.find_one({"key": "themes"})
    if not doc:
        return {"default_theme": "light_premium", "enabled": [t["key"] for t in THEME_DEFS]}
    return {"default_theme": doc.get("default_theme", "light_premium"), "enabled": doc.get("enabled", [t["key"] for t in THEME_DEFS])}


@api.get("/themes")
async def list_themes():
    settings = await _get_theme_settings()
    return {"themes": THEME_DEFS, "default_theme": settings["default_theme"], "enabled": settings["enabled"]}


class ThemeSettingsIn(BaseModel):
    default_theme: str
    enabled: List[str]


@api.get("/admin/themes")
async def admin_themes_get(user: dict = Depends(require_admin)):
    settings = await _get_theme_settings()
    return {"themes": THEME_DEFS, **settings}


@api.put("/admin/themes")
async def admin_themes_set(body: ThemeSettingsIn, user: dict = Depends(require_admin)):
    valid_keys = {t["key"] for t in THEME_DEFS}
    if body.default_theme not in valid_keys:
        raise HTTPException(status_code=400, detail="Invalid default theme")
    enabled = [k for k in body.enabled if k in valid_keys]
    if body.default_theme not in enabled:
        enabled.append(body.default_theme)
    await db.app_settings.update_one(
        {"key": "themes"},
        {"$set": {"key": "themes", "default_theme": body.default_theme, "enabled": enabled, "updated_at": now_utc().isoformat()}},
        upsert=True,
    )
    return {"ok": True}


# -------- Admin: products + orders --------
@api.get("/admin/products")
async def admin_products_list(user: dict = Depends(require_admin)):
    items = []
    async for p in db.products.find().sort("category", 1):
        items.append(sanitize(p))
    return {"products": items, "categories": PRODUCT_CATEGORIES}


@api.post("/admin/products")
async def admin_products_create(body: ProductIn, user: dict = Depends(require_admin)):
    doc = {"id": str(uuid.uuid4()), **body.dict(), "created_at": now_utc().isoformat()}
    await db.products.insert_one(doc)
    return {"product": sanitize(doc)}


@api.patch("/admin/products/{product_id}")
async def admin_products_update(product_id: str, body: ProductIn, user: dict = Depends(require_admin)):
    await db.products.update_one({"id": product_id}, {"$set": body.dict()})
    p = await db.products.find_one({"id": product_id})
    return {"product": sanitize(p)}


@api.delete("/admin/products/{product_id}")
async def admin_products_delete(product_id: str, user: dict = Depends(require_admin)):
    await db.products.delete_one({"id": product_id})
    return {"ok": True}


@api.get("/admin/orders")
async def admin_orders_list(user: dict = Depends(require_admin)):
    items = []
    async for o in db.orders.find().sort("created_at", -1):
        u = await db.users.find_one({"id": o["user_id"]})
        items.append({**sanitize(o), "user_name": u["name"] if u else None, "user_email": u["email"] if u else None})
    return {"orders": items}


@api.patch("/admin/orders/{order_id}")
async def admin_orders_update(order_id: str, body: OrderStatusIn, user: dict = Depends(require_admin)):
    await db.orders.update_one({"id": order_id}, {"$set": {"status": body.status, "updated_at": now_utc().isoformat()}})
    o = await db.orders.find_one({"id": order_id})
    # Notify user of status change
    if o:
        await _push_notification(o["user_id"], f"Order {body.status}", f"Your order #{o['id'][:8].upper()} is now {body.status}.", kind="order", ref_id=o["id"])
    return {"order": sanitize(o)}


@api.get("/admin/settings/razorpay")
async def admin_get_razorpay(user: dict = Depends(require_admin)):
    doc = await db.app_settings.find_one({"key": "razorpay"}) or {}
    secret = doc.get("key_secret", "")
    return {
        "key_id": doc.get("key_id", ""),
        "key_secret_preview": (secret[:4] + "…" + secret[-3:]) if secret else "",
        "enabled": doc.get("enabled", False),
        "lib_available": RAZORPAY_LIB,
    }


@api.put("/admin/settings/razorpay")
async def admin_set_razorpay(body: RazorpaySettingsIn, user: dict = Depends(require_admin)):
    await db.app_settings.update_one(
        {"key": "razorpay"},
        {"$set": {"key": "razorpay", "key_id": body.key_id.strip(), "key_secret": body.key_secret.strip(), "enabled": body.enabled, "updated_at": now_utc().isoformat()}},
        upsert=True,
    )
    return {"ok": True}


@api.get("/admin/settings/stripe")
async def admin_get_stripe(user: dict = Depends(require_admin)):
    doc = await db.app_settings.find_one({"key": "stripe"}) or {}
    k = doc.get("api_key", "")
    return {
        "api_key_preview": (k[:6] + "…" + k[-4:]) if k else "",
        "enabled": doc.get("enabled", True),
        "env_fallback_present": bool(STRIPE_API_KEY),
        "lib_available": STRIPE_AVAILABLE,
    }


@api.put("/admin/settings/stripe")
async def admin_set_stripe(body: StripeSettingsIn, user: dict = Depends(require_admin)):
    await db.app_settings.update_one(
        {"key": "stripe"},
        {"$set": {"key": "stripe", "api_key": body.api_key.strip(), "enabled": body.enabled, "updated_at": now_utc().isoformat()}},
        upsert=True,
    )
    return {"ok": True}


# -------- Games (Truth & Dare) --------
@api.get("/games/truth-dare")
async def truth_dare(set_id: int = 1, user: dict = Depends(get_current_user)):
    items = []
    async for q in db.tnd_questions.find({"set": set_id, "is_active": True}):
        items.append(sanitize(q))
    random.shuffle(items)
    return {"set_id": set_id, "questions": items}


@api.get("/games/random-challenge")
async def random_challenge(user: dict = Depends(get_current_user)):
    items = []
    async for i in db.daily_feed_items.find({"is_active": True}):
        items.append(sanitize(i))
    if not items:
        return {"challenge": None}
    return {"challenge": random.choice(items)}


# -------- Admin Routes --------
@api.get("/admin/stats")
async def admin_stats(user: dict = Depends(require_admin)):
    start = datetime.combine(now_utc().date(), datetime.min.time(), tzinfo=timezone.utc).isoformat()
    total_users = await db.users.count_documents({"role": {"$ne": "admin"}})
    total_couples = await db.couples.count_documents({"partner_b_id": {"$ne": None}})
    cards_today = await db.activities.count_documents({"action": {"$in": ["played", "done"]}, "timestamp": {"$gte": start}})
    # Top deck
    pipeline = [
        {"$match": {"action": {"$in": ["played", "done"]}}},
        {"$lookup": {"from": "cards", "localField": "card_id", "foreignField": "id", "as": "card"}},
        {"$unwind": "$card"},
        {"$group": {"_id": "$card.deck_id", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 1},
    ]
    top_deck = None
    async for row in db.activities.aggregate(pipeline):
        deck = await db.decks.find_one({"id": row["_id"]})
        if deck:
            top_deck = {"name": deck["name"], "plays": row["count"]}
    return {"total_users": total_users, "total_couples": total_couples, "cards_today": cards_today, "top_deck": top_deck}


@api.get("/admin/decks")
async def admin_list_decks(user: dict = Depends(require_admin)):
    items = []
    async for d in db.decks.find().sort("unlock_level", 1):
        items.append(sanitize(d))
    return {"decks": items}


@api.post("/admin/decks")
async def admin_create_deck(body: DeckIn, user: dict = Depends(require_admin)):
    if await db.decks.find_one({"slug": body.slug}):
        raise HTTPException(status_code=400, detail="Slug exists")
    doc = {"id": str(uuid.uuid4()), **body.dict(), "created_at": now_utc().isoformat()}
    await db.decks.insert_one(doc)
    return {"deck": sanitize(doc)}


@api.patch("/admin/decks/{deck_id}")
async def admin_update_deck(deck_id: str, body: DeckIn, user: dict = Depends(require_admin)):
    await db.decks.update_one({"id": deck_id}, {"$set": body.dict()})
    d = await db.decks.find_one({"id": deck_id})
    return {"deck": sanitize(d)}


@api.delete("/admin/decks/{deck_id}")
async def admin_delete_deck(deck_id: str, user: dict = Depends(require_admin)):
    await db.decks.delete_one({"id": deck_id})
    await db.cards.delete_many({"deck_id": deck_id})
    return {"ok": True}


@api.get("/admin/cards")
async def admin_list_cards(deck_id: Optional[str] = None, user: dict = Depends(require_admin)):
    q = {"deck_id": deck_id} if deck_id else {}
    items = []
    async for c in db.cards.find(q):
        items.append(sanitize(c))
    return {"cards": items}


@api.post("/admin/cards")
async def admin_create_card(body: CardIn, user: dict = Depends(require_admin)):
    doc = {
        "id": str(uuid.uuid4()),
        **body.dict(),
        "qr_code_id": body.qr_code_id or f"KMR-{uuid.uuid4().hex[:10].upper()}",
        "created_at": now_utc().isoformat(),
    }
    await db.cards.insert_one(doc)
    await db.decks.update_one({"id": body.deck_id}, {"$inc": {"card_count": 1}})
    return {"card": sanitize(doc)}


@api.patch("/admin/cards/{card_id}")
async def admin_update_card(card_id: str, body: CardIn, user: dict = Depends(require_admin)):
    await db.cards.update_one({"id": card_id}, {"$set": body.dict()})
    c = await db.cards.find_one({"id": card_id})
    return {"card": sanitize(c)}


@api.delete("/admin/cards/{card_id}")
async def admin_delete_card(card_id: str, user: dict = Depends(require_admin)):
    c = await db.cards.find_one({"id": card_id})
    await db.cards.delete_one({"id": card_id})
    if c:
        await db.decks.update_one({"id": c["deck_id"]}, {"$inc": {"card_count": -1}})
    return {"ok": True}


@api.post("/admin/cards/bulk-import")
async def admin_bulk_import(payload: dict, user: dict = Depends(require_admin)):
    items = payload.get("cards", [])
    inserted = 0
    for raw in items:
        try:
            c = CardIn(**raw)
        except Exception:
            continue
        doc = {
            "id": str(uuid.uuid4()),
            **c.dict(),
            "qr_code_id": c.qr_code_id or f"KMR-{uuid.uuid4().hex[:10].upper()}",
            "created_at": now_utc().isoformat(),
        }
        await db.cards.insert_one(doc)
        await db.decks.update_one({"id": c.deck_id}, {"$inc": {"card_count": 1}})
        inserted += 1
    return {"inserted": inserted}


@api.get("/admin/users")
async def admin_users(user: dict = Depends(require_admin)):
    items = []
    async for u in db.users.find({"role": {"$ne": "admin"}}):
        items.append(sanitize(u))
    return {"users": items}


@api.get("/admin/couples")
async def admin_couples(user: dict = Depends(require_admin)):
    items = []
    async for c in db.couples.find():
        a = await db.users.find_one({"id": c["partner_a_id"]}) if c.get("partner_a_id") else None
        b = await db.users.find_one({"id": c["partner_b_id"]}) if c.get("partner_b_id") else None
        items.append({
            "id": c["id"],
            "invite_code": c["invite_code"],
            "linked_at": c.get("linked_at"),
            "partner_a": {"id": a["id"], "name": a["name"], "email": a["email"]} if a else None,
            "partner_b": {"id": b["id"], "name": b["name"], "email": b["email"]} if b else None,
        })
    return {"couples": items}


@api.get("/admin/unlock-codes")
async def admin_codes(user: dict = Depends(require_admin)):
    items = []
    async for c in db.unlock_codes.find().sort("created_at", -1):
        items.append(sanitize(c))
    return {"codes": items}


@api.post("/admin/unlock-codes")
async def admin_create_codes(body: UnlockCodeIn, user: dict = Depends(require_admin)):
    deck = await db.decks.find_one({"id": body.deck_id})
    if not deck:
        raise HTTPException(status_code=404, detail="Deck not found")
    created = []
    for _ in range(max(1, min(body.count, 50))):
        doc = {
            "id": str(uuid.uuid4()),
            "code": gen_code(8),
            "deck_id": body.deck_id,
            "is_used": False,
            "used_by_user_id": None,
            "created_at": now_utc().isoformat(),
        }
        await db.unlock_codes.insert_one(doc)
        created.append(sanitize(doc))
    return {"codes": created}


@api.get("/admin/subscriptions")
async def admin_subs(user: dict = Depends(require_admin)):
    items = []
    async for s in db.subscriptions.find().sort("start_date", -1):
        u = await db.users.find_one({"id": s["user_id"]})
        items.append({**sanitize(s), "user_name": u["name"] if u else None, "user_email": u["email"] if u else None})
    return {"subscriptions": items}


@api.get("/admin/plans")
async def admin_plans(user: dict = Depends(require_admin)):
    return await plans()


# Root
@api.get("/")
async def root():
    return {"message": "Kamoraa API", "version": "0.1.0"}


app.include_router(api)

# --- Mount modular routers (new feature endpoints live here) ---
# Imported after ``api`` include so all shared globals in this module are defined first.
from routers import articles as _articles, coupons as _coupons, ai_settings as _ai_settings, extras as _extras  # noqa: E402
app.include_router(_articles.router)
app.include_router(_coupons.router)
app.include_router(_ai_settings.router)
app.include_router(_extras.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,  # mobile uses bearer tokens
    allow_methods=["*"],
    allow_headers=["*"],
)
