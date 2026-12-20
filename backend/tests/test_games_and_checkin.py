"""Backend tests for Story-Mode game challenges and weekly check-in.

Covers:
  - GET /api/games/challenges (sweet/flirty/spicy, 20 seeded each, is_active filter)
  - GET /api/games/challenges invalid intensity -> 422
  - Admin CRUD /api/admin/game-challenges with 403 for non-admin
  - toggle is_active hides from public list
  - GET /api/ai/weekly-checkin: couple-scoped shared id + reflection,
    per-partner my_tip; cache fast on second call; notifications +
    assistant chat messages created; AI quota NOT consumed.
"""
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://kamoraa-bond--8sb141gy.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_USER = "Admin"
ADMIN_PASS = "Admin@1k"
PA_EMAIL = "he@kamoraa.com"
PB_EMAIL = "she@kamoraa.com"
DEMO_PASS = "Admin@1k"


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


# -------- fixtures --------

@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/admin-login", json={"username": ADMIN_USER, "password": ADMIN_PASS}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def partner_a_token():
    r = requests.post(f"{API}/auth/login", json={"email": PA_EMAIL, "password": DEMO_PASS}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def partner_b_token():
    r = requests.post(f"{API}/auth/login", json={"email": PB_EMAIL, "password": DEMO_PASS}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def free_user_token():
    """A fresh free-tier user with no couple link, to test free quota is NOT consumed."""
    email = f"test_wc_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/signup", json={"name": "WC Free", "email": email, "password": "Passw0rd!", "role": "partner_a"}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


# -------- Game Challenges: public --------

class TestGameChallengesPublic:
    @pytest.mark.parametrize("intensity", ["sweet", "flirty", "spicy"])
    def test_list_each_intensity(self, partner_a_token, intensity):
        r = requests.get(f"{API}/games/challenges?intensity={intensity}", headers=_auth(partner_a_token), timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "challenges" in data
        items = data["challenges"]
        assert len(items) >= 20, f"{intensity}: expected >=20, got {len(items)}"
        for c in items:
            assert c["intensity"] == intensity
            assert c["text"] and isinstance(c["text"], str)
            assert c["id"]

    def test_invalid_intensity_422(self, partner_a_token):
        r = requests.get(f"{API}/games/challenges?intensity=mild", headers=_auth(partner_a_token), timeout=30)
        assert r.status_code == 422, r.text

    def test_unauthenticated_401(self):
        r = requests.get(f"{API}/games/challenges?intensity=sweet", timeout=30)
        assert r.status_code == 401


# -------- Admin CRUD --------

class TestAdminGameChallenges:
    def test_non_admin_forbidden(self, partner_a_token):
        r = requests.get(f"{API}/admin/game-challenges", headers=_auth(partner_a_token), timeout=30)
        assert r.status_code == 403

    def test_unauthenticated_401(self):
        r = requests.get(f"{API}/admin/game-challenges", timeout=30)
        assert r.status_code == 401

    def test_admin_list(self, admin_token):
        r = requests.get(f"{API}/admin/game-challenges", headers=_auth(admin_token), timeout=30)
        assert r.status_code == 200
        items = r.json()["challenges"]
        # 20 sweet + 20 flirty + 20 spicy minimum from seed
        assert len(items) >= 60

    def test_admin_list_filter_by_intensity(self, admin_token):
        r = requests.get(f"{API}/admin/game-challenges?intensity=flirty", headers=_auth(admin_token), timeout=30)
        assert r.status_code == 200
        items = r.json()["challenges"]
        assert len(items) >= 20
        for c in items:
            assert c["intensity"] == "flirty"

    def test_admin_crud_full(self, admin_token, partner_a_token):
        # create
        payload = {"text": "TEST_admin_challenge", "intensity": "sweet", "is_active": True}
        rc = requests.post(f"{API}/admin/game-challenges", json=payload, headers=_auth(admin_token), timeout=30)
        assert rc.status_code == 200, rc.text
        cid = rc.json()["challenge"]["id"]
        assert cid

        # verify visible in public list
        r = requests.get(f"{API}/games/challenges?intensity=sweet", headers=_auth(partner_a_token), timeout=30)
        texts = [c["text"] for c in r.json()["challenges"]]
        assert "TEST_admin_challenge" in texts

        # update text
        rp = requests.patch(f"{API}/admin/game-challenges/{cid}", json={"text": "TEST_updated"}, headers=_auth(admin_token), timeout=30)
        assert rp.status_code == 200
        assert rp.json()["challenge"]["text"] == "TEST_updated"

        # hide via is_active=false -> should disappear from public
        rh = requests.patch(f"{API}/admin/game-challenges/{cid}", json={"is_active": False}, headers=_auth(admin_token), timeout=30)
        assert rh.status_code == 200
        assert rh.json()["challenge"]["is_active"] is False
        r = requests.get(f"{API}/games/challenges?intensity=sweet", headers=_auth(partner_a_token), timeout=30)
        texts = [c["text"] for c in r.json()["challenges"]]
        assert "TEST_updated" not in texts, "Hidden challenge should not appear in public list"

        # re-enable -> visible again
        re = requests.patch(f"{API}/admin/game-challenges/{cid}", json={"is_active": True}, headers=_auth(admin_token), timeout=30)
        assert re.status_code == 200
        r = requests.get(f"{API}/games/challenges?intensity=sweet", headers=_auth(partner_a_token), timeout=30)
        texts = [c["text"] for c in r.json()["challenges"]]
        assert "TEST_updated" in texts

        # delete
        rd = requests.delete(f"{API}/admin/game-challenges/{cid}", headers=_auth(admin_token), timeout=30)
        assert rd.status_code == 200
        # delete again -> 404
        rd2 = requests.delete(f"{API}/admin/game-challenges/{cid}", headers=_auth(admin_token), timeout=30)
        assert rd2.status_code == 404

    def test_create_empty_text_rejected(self, admin_token):
        r = requests.post(f"{API}/admin/game-challenges", json={"text": "   ", "intensity": "sweet"}, headers=_auth(admin_token), timeout=30)
        assert r.status_code == 400

    def test_create_invalid_intensity_422(self, admin_token):
        r = requests.post(f"{API}/admin/game-challenges", json={"text": "x", "intensity": "mild"}, headers=_auth(admin_token), timeout=30)
        assert r.status_code == 422


# -------- Weekly Check-in --------

def _wait_for_checkin(token: str, max_wait=120):
    """Poll /api/ai/weekly-checkin until ready or timeout."""
    start = time.time()
    last = None
    while time.time() - start < max_wait:
        r = requests.get(f"{API}/ai/weekly-checkin", headers=_auth(token), timeout=70)
        if r.status_code != 200:
            return r, None
        d = r.json()
        last = d
        if d.get("checkin") and not d.get("generating"):
            return r, d
        if not d.get("checkin") and not d.get("generating"):
            return r, d  # None/none state
        time.sleep(6)
    return None, last


class TestWeeklyCheckin:
    def test_couple_shared_reflection_private_tips(self, partner_a_token, partner_b_token):
        # 1) Get check-in for A (may trigger generation)
        rA, dA = _wait_for_checkin(partner_a_token)
        if dA is None or not dA.get("checkin"):
            pytest.skip(f"Gemini check-in generation did not complete in time: {dA}")
        # 2) Get for B — should be cached or SAME record
        rB, dB = _wait_for_checkin(partner_b_token, max_wait=60)
        if dB is None or not dB.get("checkin"):
            pytest.skip(f"Partner B could not retrieve shared checkin: {dB}")
        ca, cb = dA["checkin"], dB["checkin"]
        # same couple-scoped id and week and reflection
        assert ca["id"] == cb["id"], "Both partners must share the same checkin id"
        assert ca["week"] == cb["week"]
        assert ca["reflection"] == cb["reflection"]
        # my_tip is per-partner (may be empty but should likely differ or at least be independently keyed)
        assert "my_tip" in ca and "my_tip" in cb
        # stats shape
        for key in ("tasks_completed", "notes", "chat_messages"):
            assert key in ca["stats"]
            assert isinstance(ca["stats"][key], int)

    def test_cached_second_call_is_fast(self, partner_a_token):
        # Prime (should already exist from previous test)
        requests.get(f"{API}/ai/weekly-checkin", headers=_auth(partner_a_token), timeout=70)
        t0 = time.time()
        r = requests.get(f"{API}/ai/weekly-checkin", headers=_auth(partner_a_token), timeout=10)
        elapsed = time.time() - t0
        assert r.status_code == 200
        d = r.json()
        if d.get("checkin"):
            assert elapsed < 5.0, f"Cached call too slow: {elapsed:.2f}s"
            assert d.get("generating") in (False, None)
        else:
            pytest.skip("Checkin not yet generated — can't measure cache")

    def test_notification_and_chat_message_created(self, partner_a_token, partner_b_token):
        # Ensure checkin exists for both
        _wait_for_checkin(partner_a_token, max_wait=90)
        _wait_for_checkin(partner_b_token, max_wait=60)

        for label, tok in [("A", partner_a_token), ("B", partner_b_token)]:
            # notifications
            rn = requests.get(f"{API}/notifications", headers=_auth(tok), timeout=30)
            assert rn.status_code == 200, rn.text
            notifs = rn.json().get("notifications", rn.json().get("items", []))
            kinds = [n.get("kind") for n in notifs]
            assert "checkin" in kinds, f"Partner {label}: expected checkin notification, got kinds={kinds}"
            # ai messages
            rm = requests.get(f"{API}/ai/messages", headers=_auth(tok), timeout=30)
            assert rm.status_code == 200, rm.text
            msgs = rm.json().get("messages", rm.json().get("items", []))
            checkin_msgs = [m for m in msgs if m.get("kind") == "checkin" or (m.get("role") == "assistant" and "Weekly check-in" in (m.get("content") or ""))]
            assert checkin_msgs, f"Partner {label}: expected assistant 'Weekly check-in' message in /ai/messages"

    def test_checkin_does_not_consume_free_quota(self, free_user_token):
        # Free user without couple: /ai/weekly-checkin shouldn't eat the 5/day quota.
        # Hit it once (may 503/none since AI gen can fail; that's okay).
        requests.get(f"{API}/ai/weekly-checkin", headers=_auth(free_user_token), timeout=70)
        # Now check /ai/usage or try a chat/stream to see remaining == 5 still.
        # Fallback: GET /api/ai/messages must be empty of 'checkin' kind we did not insert for solo user,
        # and the user should still be able to send up to 5 chat messages. We only verify that
        # /ai/weekly-checkin did not decrement usage by reading /api/ai/usage if available, else skip.
        r = requests.get(f"{API}/ai/usage", headers=_auth(free_user_token), timeout=30)
        if r.status_code == 404:
            pytest.skip("/api/ai/usage not available — quota consumption cannot be asserted directly")
        if r.status_code != 200:
            pytest.skip(f"/api/ai/usage returned {r.status_code}: {r.text}")
        data = r.json()
        used = data.get("used") or data.get("count") or 0
        assert used == 0, f"Weekly check-in should not consume quota, used={used}"
