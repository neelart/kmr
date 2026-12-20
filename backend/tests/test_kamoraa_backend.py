"""Kamoraa Backend API Tests - Comprehensive coverage"""
import os
import uuid
import time
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://kamoraa-bond--8sb141gy.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_USER = "Admin"
ADMIN_PASS = "Admin@1k"


def _uniq_email(tag="u"):
    return f"test_{tag}_{uuid.uuid4().hex[:8]}@example.com"


# ---------- Health ----------
class TestHealth:
    def test_api_root(self):
        r = requests.get(f"{API}/")
        assert r.status_code == 200
        data = r.json()
        assert "message" in data


# ---------- Auth ----------
class TestAuth:
    def test_signup_login_me_flow(self):
        email = _uniq_email("auth")
        payload = {"name": "Auth User", "email": email, "password": "Passw0rd!", "role": "partner_a"}
        r = requests.post(f"{API}/auth/signup", json=payload)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "token" in d and "user" in d
        assert d["user"]["email"] == email
        assert d["user"]["subscription_tier"] == "free"
        assert d["user"]["role"] == "partner_a"
        assert "password_hash" not in d["user"]
        token = d["token"]

        # duplicate signup
        r2 = requests.post(f"{API}/auth/signup", json=payload)
        assert r2.status_code == 400

        # login
        r3 = requests.post(f"{API}/auth/login", json={"email": email, "password": "Passw0rd!"})
        assert r3.status_code == 200
        assert "token" in r3.json()

        # bad login
        r4 = requests.post(f"{API}/auth/login", json={"email": email, "password": "wrong"})
        assert r4.status_code == 401

        # me
        r5 = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r5.status_code == 200
        assert r5.json()["user"]["email"] == email

        # me without token
        r6 = requests.get(f"{API}/auth/me")
        assert r6.status_code == 401

    def test_admin_login(self):
        r = requests.post(f"{API}/auth/admin-login", json={"username": ADMIN_USER, "password": ADMIN_PASS})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["user"]["role"] == "admin"
        assert "token" in d

        # wrong pw
        r2 = requests.post(f"{API}/auth/admin-login", json={"username": ADMIN_USER, "password": "wrong"})
        assert r2.status_code == 401


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/admin-login", json={"username": ADMIN_USER, "password": ADMIN_PASS})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture
def free_user():
    email = _uniq_email("free")
    payload = {"name": "Free User", "email": email, "password": "Passw0rd!", "role": "partner_a"}
    r = requests.post(f"{API}/auth/signup", json=payload)
    assert r.status_code == 200
    d = r.json()
    return {"token": d["token"], "user": d["user"], "email": email, "password": "Passw0rd!"}


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


# ---------- Decks & Cards ----------
class TestDecks:
    def test_list_decks_free_user(self, free_user):
        r = requests.get(f"{API}/decks", headers=_auth(free_user["token"]))
        assert r.status_code == 200
        decks = r.json()["decks"]
        slugs = {d["slug"]: d for d in decks}
        assert {"blooming", "romance", "passion", "kamasutra"}.issubset(slugs.keys())
        assert slugs["blooming"]["is_unlocked"] is True
        assert slugs["romance"]["is_unlocked"] is False
        assert slugs["passion"]["is_unlocked"] is False
        assert slugs["kamasutra"]["is_unlocked"] is False

    def test_get_deck_blooming(self, free_user):
        r = requests.get(f"{API}/decks/blooming", headers=_auth(free_user["token"]))
        assert r.status_code == 200
        deck = r.json()["deck"]
        assert deck["slug"] == "blooming"
        assert deck["is_unlocked"] is True
        assert len(deck["cards"]) == 5
        for c in deck["cards"]:
            assert c["partner_a_content"]
            assert c["partner_b_content"]
            assert c["qr_code_id"]

    def test_qr_role_content_partner_a(self, free_user):
        # get a blooming card qr
        r = requests.get(f"{API}/decks/blooming", headers=_auth(free_user["token"]))
        card = r.json()["deck"]["cards"][0]
        qr = card["qr_code_id"]
        r2 = requests.get(f"{API}/cards/qr/{qr}", headers=_auth(free_user["token"]))
        assert r2.status_code == 200
        d = r2.json()["card"]
        assert d["role"] == "partner_a"
        assert d["role_content"] == card["partner_a_content"]

    def test_qr_role_content_partner_b(self):
        email = _uniq_email("pb")
        r = requests.post(f"{API}/auth/signup", json={"name": "PB", "email": email, "password": "Passw0rd!", "role": "partner_b"})
        tok = r.json()["token"]
        r = requests.get(f"{API}/decks/blooming", headers=_auth(tok))
        card = r.json()["deck"]["cards"][0]
        r2 = requests.get(f"{API}/cards/qr/{card['qr_code_id']}", headers=_auth(tok))
        d = r2.json()["card"]
        assert d["role"] == "partner_b"
        assert d["role_content"] == card["partner_b_content"]


# ---------- Couples ----------
class TestCouples:
    def test_invite_and_link(self):
        # user A
        emailA = _uniq_email("A")
        rA = requests.post(f"{API}/auth/signup", json={"name": "A", "email": emailA, "password": "Passw0rd!", "role": "partner_a"})
        tokA = rA.json()["token"]
        # create invite
        r = requests.post(f"{API}/couples/invite", headers=_auth(tokA))
        assert r.status_code == 200
        code = r.json()["invite_code"]
        assert code

        # user B
        emailB = _uniq_email("B")
        rB = requests.post(f"{API}/auth/signup", json={"name": "B", "email": emailB, "password": "Passw0rd!", "role": "partner_b"})
        tokB = rB.json()["token"]

        # link
        r2 = requests.post(f"{API}/couples/link", json={"invite_code": code}, headers=_auth(tokB))
        assert r2.status_code == 200, r2.text
        assert r2.json()["ok"] is True

        # couples/me for B
        r3 = requests.get(f"{API}/couples/me", headers=_auth(tokB))
        assert r3.status_code == 200
        data = r3.json()
        assert data["couple"] is not None
        assert data["partner"]["name"] == "A"

        # bad code
        r4 = requests.post(f"{API}/couples/link", json={"invite_code": "BADCODE"}, headers=_auth(tokB))
        assert r4.status_code in (400, 404)


# ---------- Activities & Daily limit ----------
class TestActivities:
    def test_activity_today_and_limit(self, free_user):
        tok = free_user["token"]
        # Initially zero
        r = requests.get(f"{API}/activities/today", headers=_auth(tok))
        assert r.status_code == 200
        d = r.json()
        assert d["played_today"] == 0
        assert d["limit"] == 5
        assert d["remaining"] == 5

        # get a card id
        deck = requests.get(f"{API}/decks/blooming", headers=_auth(tok)).json()["deck"]
        card_id = deck["cards"][0]["id"]

        # log 5 played
        for i in range(5):
            r = requests.post(f"{API}/activities", json={"card_id": card_id, "action": "played"}, headers=_auth(tok))
            assert r.status_code == 200, r.text

        # today should be 5
        r = requests.get(f"{API}/activities/today", headers=_auth(tok))
        assert r.json()["played_today"] == 5

        # 6th must 402
        r = requests.post(f"{API}/activities", json={"card_id": card_id, "action": "played"}, headers=_auth(tok))
        assert r.status_code == 402

        # saved action should still work
        r = requests.post(f"{API}/activities", json={"card_id": card_id, "action": "saved"}, headers=_auth(tok))
        assert r.status_code == 200


# ---------- Unlock redeem ----------
class TestUnlockCode:
    def test_redeem_romance_code(self, admin_token):
        # get a romance unused code
        r = requests.get(f"{API}/admin/unlock-codes", headers=_auth(admin_token))
        assert r.status_code == 200
        codes = r.json()["codes"]
        # Find romance deck id
        dr = requests.get(f"{API}/admin/decks", headers=_auth(admin_token))
        romance = next(d for d in dr.json()["decks"] if d["slug"] == "romance")
        unused = [c for c in codes if c["deck_id"] == romance["id"] and not c.get("is_used")]
        if not unused:
            # create one
            r = requests.post(f"{API}/admin/unlock-codes", json={"deck_id": romance["id"], "count": 1}, headers=_auth(admin_token))
            assert r.status_code == 200
            code = r.json()["codes"][0]["code"]
        else:
            code = unused[0]["code"]

        # signup a fresh user, redeem
        email = _uniq_email("rd")
        u = requests.post(f"{API}/auth/signup", json={"name": "RD", "email": email, "password": "Passw0rd!", "role": "partner_a"}).json()
        tok = u["token"]
        r = requests.post(f"{API}/unlock/redeem", json={"code": code}, headers=_auth(tok))
        assert r.status_code == 200, r.text
        assert r.json()["deck"]["slug"] == "romance"

        # deck now unlocked
        decks = requests.get(f"{API}/decks", headers=_auth(tok)).json()["decks"]
        romance_user = next(d for d in decks if d["slug"] == "romance")
        assert romance_user["is_unlocked"] is True

        # reuse should fail
        r = requests.post(f"{API}/unlock/redeem", json={"code": code}, headers=_auth(tok))
        assert r.status_code == 400


# ---------- Subscription ----------
class TestSubscription:
    def test_plans(self):
        # plans is public? Actually looking at code, no auth required; decorator has no Depends
        r = requests.get(f"{API}/subscription/plans")
        assert r.status_code == 200
        plans = {p["plan"]: p for p in r.json()["plans"]}
        assert plans["monthly"]["price_inr"] == 399
        assert plans["yearly"]["price_inr"] == 3499
        assert plans["kamasutra"]["price_inr"] == 999

    def test_mock_purchase_monthly(self, free_user):
        tok = free_user["token"]
        r = requests.post(f"{API}/subscription/mock-purchase", json={"plan": "monthly"}, headers=_auth(tok))
        assert r.status_code == 200, r.text
        # verify tier updated
        me = requests.get(f"{API}/auth/me", headers=_auth(tok)).json()["user"]
        assert me["subscription_tier"] in ("monthly", "unlimited_love")
        # romance & passion now unlocked
        decks = {d["slug"]: d for d in requests.get(f"{API}/decks", headers=_auth(tok)).json()["decks"]}
        assert decks["romance"]["is_unlocked"] is True
        assert decks["passion"]["is_unlocked"] is True
        assert decks["kamasutra"]["is_unlocked"] is False

    def test_mock_purchase_kamasutra(self, free_user):
        tok = free_user["token"]
        r = requests.post(f"{API}/subscription/mock-purchase", json={"plan": "kamasutra"}, headers=_auth(tok))
        assert r.status_code == 200
        decks = {d["slug"]: d for d in requests.get(f"{API}/decks", headers=_auth(tok)).json()["decks"]}
        assert decks["kamasutra"]["is_unlocked"] is True


# ---------- Games ----------
class TestGames:
    def test_truth_dare_set1(self, free_user):
        r = requests.get(f"{API}/games/truth-dare?set_id=1", headers=_auth(free_user["token"]))
        assert r.status_code == 200
        qs = r.json()["questions"]
        assert len(qs) == 10
        types = {q["type"] for q in qs}
        assert "truth" in types and "dare" in types


# ---------- Daily Feed ----------
class TestDailyFeed:
    def test_daily_feed(self, free_user):
        r = requests.get(f"{API}/daily-feed", headers=_auth(free_user["token"]))
        assert r.status_code == 200
        d = r.json()
        assert d["today"] is not None
        assert len(d["feed"]) >= 10


# ---------- Admin ----------
class TestAdmin:
    def test_admin_stats(self, admin_token):
        r = requests.get(f"{API}/admin/stats", headers=_auth(admin_token))
        assert r.status_code == 200
        d = r.json()
        for k in ("total_users", "total_couples", "cards_today", "top_deck"):
            assert k in d

    def test_admin_without_token(self):
        r = requests.get(f"{API}/admin/stats")
        assert r.status_code == 401

    def test_admin_with_non_admin_token(self, free_user):
        r = requests.get(f"{API}/admin/stats", headers=_auth(free_user["token"]))
        assert r.status_code == 403

    def test_admin_list_endpoints(self, admin_token):
        for path, key in [
            ("/admin/decks", "decks"),
            ("/admin/cards", "cards"),
            ("/admin/users", "users"),
            ("/admin/couples", "couples"),
            ("/admin/unlock-codes", "codes"),
            ("/admin/subscriptions", "subscriptions"),
        ]:
            r = requests.get(f"{API}{path}", headers=_auth(admin_token))
            assert r.status_code == 200, f"{path} -> {r.status_code} {r.text}"
            assert key in r.json()

    def test_admin_deck_crud(self, admin_token):
        slug = f"test-deck-{uuid.uuid4().hex[:6]}"
        payload = {"name": "Test Deck", "slug": slug, "description": "t", "card_count": 0, "unlock_level": 0, "is_visible": True, "cover_image_url": ""}
        r = requests.post(f"{API}/admin/decks", json=payload, headers=_auth(admin_token))
        assert r.status_code == 200, r.text
        deck_id = r.json()["deck"]["id"]

        # update
        payload["description"] = "updated"
        r2 = requests.patch(f"{API}/admin/decks/{deck_id}", json=payload, headers=_auth(admin_token))
        assert r2.status_code == 200
        assert r2.json()["deck"]["description"] == "updated"

        # create a card in this deck
        card_payload = {
            "deck_id": deck_id, "title": "T", "instruction": "I",
            "partner_a_content": "A", "partner_b_content": "B",
            "media_url": "", "qr_code_id": "", "is_active": True
        }
        rc = requests.post(f"{API}/admin/cards", json=card_payload, headers=_auth(admin_token))
        assert rc.status_code == 200
        card = rc.json()["card"]
        assert card["qr_code_id"]

        # bulk import
        bulk = {"cards": [card_payload, card_payload]}
        rb = requests.post(f"{API}/admin/cards/bulk-import", json=bulk, headers=_auth(admin_token))
        assert rb.status_code == 200
        assert rb.json()["inserted"] == 2

        # delete deck -> should also delete its cards
        r3 = requests.delete(f"{API}/admin/decks/{deck_id}", headers=_auth(admin_token))
        assert r3.status_code == 200

        r4 = requests.get(f"{API}/admin/cards?deck_id={deck_id}", headers=_auth(admin_token))
        assert r4.status_code == 200
        assert r4.json()["cards"] == []

    def test_admin_generate_unlock_codes(self, admin_token):
        dr = requests.get(f"{API}/admin/decks", headers=_auth(admin_token))
        romance = next(d for d in dr.json()["decks"] if d["slug"] == "romance")
        r = requests.post(f"{API}/admin/unlock-codes", json={"deck_id": romance["id"], "count": 3}, headers=_auth(admin_token))
        assert r.status_code == 200
        codes = r.json()["codes"]
        assert len(codes) == 3
        for c in codes:
            assert c["code"]
            assert c["is_used"] is False
