"""
Iteration 2: New backend endpoints testing for Kamoraa.
Covers:
 - Demo user login (partner_a / partner_b)
 - Demo couple linkage (GET /api/couples/me)
 - Razorpay config / create-order / verify (mock + live modes)
 - Stripe checkout / status
 - Admin settings GET/PUT /api/admin/settings/razorpay
 - Backward compat: /subscription/mock-purchase + /api/decks + /api/auth/me
"""

import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://kamoraa-bond--8sb141gy.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_A = "he@kamoraa.com"
DEMO_B = "she@kamoraa.com"
DEMO_PW = "Admin@1k"
ADMIN_USER = "Admin"
ADMIN_PW = "Admin@1k"


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=30)
    return r


def _admin_login():
    r = requests.post(f"{API}/auth/admin-login", json={"username": ADMIN_USER, "password": ADMIN_PW}, timeout=30)
    assert r.status_code == 200, f"admin-login failed: {r.status_code} {r.text}"
    return r.json()["token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def _signup_fresh():
    email = f"test_{uuid.uuid4().hex[:10]}@example.com"
    r = requests.post(
        f"{API}/auth/signup",
        json={"name": "Test User", "email": email, "password": "Password@1a", "role": "partner_a"},
        timeout=30,
    )
    assert r.status_code == 200, f"signup failed {r.status_code} {r.text}"
    data = r.json()
    return data["token"], data["user"], email


# ---------------- Module-level cleanup: ensure razorpay disabled at start & end ----------------
@pytest.fixture(scope="module", autouse=True)
def _reset_razorpay_settings():
    # Before tests: reset to disabled/empty
    try:
        token = _admin_login()
        requests.put(f"{API}/admin/settings/razorpay",
                     headers=_auth(token),
                     json={"key_id": "", "key_secret": "", "enabled": False},
                     timeout=15)
    except Exception:
        pass
    yield
    # After tests: reset again
    try:
        token = _admin_login()
        requests.put(f"{API}/admin/settings/razorpay",
                     headers=_auth(token),
                     json={"key_id": "", "key_secret": "", "enabled": False},
                     timeout=15)
    except Exception:
        pass


# ---------------- Demo users ----------------
class TestDemoUsers:
    def test_partner_a_login(self):
        r = _login(DEMO_A, DEMO_PW)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "token" in d and d["user"]["role"] == "partner_a"
        assert d["user"]["email"] == DEMO_A

    def test_partner_b_login(self):
        r = _login(DEMO_B, DEMO_PW)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "token" in d and d["user"]["role"] == "partner_b"

    def test_demo_couple_prelinked(self):
        ra = _login(DEMO_A, DEMO_PW).json()
        tok = ra["token"]
        r = requests.get(f"{API}/couples/me", headers=_auth(tok), timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("couple") is not None, f"No couple returned: {d}"
        partner = d.get("partner")
        assert partner is not None
        # partner object is {id, name, role} (no email in this endpoint)
        assert partner.get("role") == "partner_b"
        assert partner.get("name") == "Partner B"


# ---------------- Razorpay (mock mode by default) ----------------
class TestRazorpayMock:
    def test_config_disabled_by_default(self):
        r = requests.get(f"{API}/subscription/razorpay/config", timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["enabled"] is False
        assert d["key_id"] == ""

    def test_create_order_mock_monthly(self):
        tok, _, _ = _signup_fresh()
        r = requests.post(f"{API}/subscription/razorpay/create-order",
                          headers=_auth(tok), json={"plan": "monthly"}, timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["order_id"].startswith("order_mock_"), d
        assert d["amount"] == 39900
        assert d["currency"] == "INR"
        assert d["mode"] == "mock"

    def test_verify_activates_monthly_and_is_idempotent(self):
        tok, _, _ = _signup_fresh()
        # Create order
        co = requests.post(f"{API}/subscription/razorpay/create-order",
                           headers=_auth(tok), json={"plan": "monthly"}, timeout=15).json()
        order_id = co["order_id"]
        # First verify -> activate
        v1 = requests.post(f"{API}/subscription/razorpay/verify",
                           headers=_auth(tok),
                           json={"order_id": order_id, "payment_id": f"pay_mock_{uuid.uuid4().hex[:10]}"},
                           timeout=15)
        assert v1.status_code == 200, v1.text
        d1 = v1.json()
        assert d1.get("ok") is True
        # /auth/me returns {user: {...}}
        me = requests.get(f"{API}/auth/me", headers=_auth(tok), timeout=15).json()
        me_u = me.get("user", me)
        assert me_u["subscription_tier"] in ("monthly", "unlimited_love")
        # Idempotent: 2nd verify
        v2 = requests.post(f"{API}/subscription/razorpay/verify",
                           headers=_auth(tok),
                           json={"order_id": order_id, "payment_id": "pay_mock_retry"},
                           timeout=15)
        assert v2.status_code == 200, v2.text
        d2 = v2.json()
        assert d2.get("ok") is True and d2.get("already") is True
        # Only one subscription row for this user+order
        sub = requests.get(f"{API}/subscription/me", headers=_auth(tok), timeout=15).json()
        rz_subs = [s for s in sub["subscriptions"] if s.get("provider") == "razorpay" and s.get("plan") == "monthly"]
        assert len(rz_subs) == 1, f"duplicate subscription rows: {rz_subs}"

    def test_kamasutra_unlock_flag_mock(self):
        tok, _, _ = _signup_fresh()
        co = requests.post(f"{API}/subscription/razorpay/create-order",
                           headers=_auth(tok), json={"plan": "kamasutra"}, timeout=15).json()
        assert co["mode"] == "mock"
        v = requests.post(f"{API}/subscription/razorpay/verify",
                          headers=_auth(tok),
                          json={"order_id": co["order_id"], "payment_id": "pay_mock_k"},
                          timeout=15)
        assert v.status_code == 200, v.text
        me = requests.get(f"{API}/auth/me", headers=_auth(tok), timeout=15).json()
        me_u = me.get("user", me)
        assert me_u.get("kamasutra_unlocked") is True


# ---------------- Stripe ----------------
class TestStripe:
    def test_checkout_session_created(self):
        tok, _, _ = _signup_fresh()
        r = requests.post(f"{API}/subscription/stripe/checkout",
                          headers=_auth(tok),
                          json={"plan": "monthly", "origin_url": "http://localhost:3000"},
                          timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "url" in d and "session_id" in d
        assert d["session_id"].startswith("cs_"), d
        # Persist session_id on class for next test
        TestStripe.session_id = d["session_id"]
        TestStripe.token = tok

    def test_status_endpoint_responds(self):
        tok = getattr(TestStripe, "token", None)
        sid = getattr(TestStripe, "session_id", None)
        if not sid:
            pytest.skip("no session_id from prior test")
        r = requests.get(f"{API}/subscription/stripe/status/{sid}",
                         headers=_auth(tok), timeout=30)
        # BUG: backend raises 500 when Stripe API can't find the session created via emergentintegrations wrapper.
        # Expected: 200 with status/payment_status fields (per review spec).
        if r.status_code == 500:
            pytest.fail(
                f"Stripe /status/{{session_id}} returned 500: {r.text}. "
                "Backend uncaught CheckoutError -> No such checkout.session. "
                "Needs try/except around sc.get_checkout_status + graceful response."
            )
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("status", "payment_status", "amount_total", "currency"):
            assert k in d, f"missing key {k}: {d}"


# ---------------- Admin settings ----------------
class TestAdminSettings:
    def test_get_without_admin_token_unauthorized(self):
        # No token
        r = requests.get(f"{API}/admin/settings/razorpay", timeout=15)
        assert r.status_code in (401, 403), r.status_code
        # Non-admin token
        tok, _, _ = _signup_fresh()
        r2 = requests.get(f"{API}/admin/settings/razorpay", headers=_auth(tok), timeout=15)
        assert r2.status_code in (401, 403), r2.status_code

    def test_get_with_admin_token(self):
        tok = _admin_login()
        r = requests.get(f"{API}/admin/settings/razorpay", headers=_auth(tok), timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("key_id", "key_secret_preview", "enabled", "lib_available"):
            assert k in d, f"missing {k}"

    def test_put_updates_and_preview_masks_secret(self):
        tok = _admin_login()
        new = {"key_id": "rzp_test_abc", "key_secret": "secret123", "enabled": True}
        p = requests.put(f"{API}/admin/settings/razorpay", headers=_auth(tok), json=new, timeout=15)
        assert p.status_code == 200, p.text
        g = requests.get(f"{API}/admin/settings/razorpay", headers=_auth(tok), timeout=15).json()
        assert g["key_id"] == "rzp_test_abc"
        assert g["enabled"] is True
        # first 4 + ... + last 3 of 'secret123'  -> 'secr' + '…' + '123'
        assert g["key_secret_preview"].startswith("secr")
        assert g["key_secret_preview"].endswith("123")

        # Public config reflects enabled + key_id
        cfg = requests.get(f"{API}/subscription/razorpay/config", timeout=15).json()
        assert cfg["enabled"] is True
        assert cfg["key_id"] == "rzp_test_abc"

    def test_live_mode_attempts_real_razorpay(self):
        # Settings still enabled=true with fake keys from previous test
        tok, _, _ = _signup_fresh()
        r = requests.post(f"{API}/subscription/razorpay/create-order",
                          headers=_auth(tok), json={"plan": "monthly"}, timeout=30)
        # Either mode='live' (if SDK call succeeded unexpectedly) or 4xx/5xx due to bad creds.
        if r.status_code == 200:
            d = r.json()
            assert d["mode"] == "live", f"Expected live mode when enabled=true with keys, got {d}"
        else:
            assert r.status_code in (400, 401, 500, 502), f"Unexpected status {r.status_code}: {r.text}"

    def test_reset_to_disabled(self):
        tok = _admin_login()
        r = requests.put(f"{API}/admin/settings/razorpay", headers=_auth(tok),
                         json={"key_id": "", "key_secret": "", "enabled": False}, timeout=15)
        assert r.status_code == 200
        cfg = requests.get(f"{API}/subscription/razorpay/config", timeout=15).json()
        assert cfg["enabled"] is False
        assert cfg["key_id"] == ""


# ---------------- Backward compat ----------------
class TestBackwardCompat:
    def test_mock_purchase_yearly_still_works(self):
        tok, _, _ = _signup_fresh()
        r = requests.post(f"{API}/subscription/mock-purchase",
                          headers=_auth(tok), json={"plan": "yearly"}, timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("ok") is True
        me = requests.get(f"{API}/auth/me", headers=_auth(tok), timeout=15).json()
        me_u = me.get("user", me)
        assert me_u["subscription_tier"] in ("yearly", "unlimited_love")

    def test_decks_and_me(self):
        tok, _, _ = _signup_fresh()
        d = requests.get(f"{API}/decks", headers=_auth(tok), timeout=15)
        assert d.status_code == 200
        body = d.json()
        decks = body.get("decks", body) if isinstance(body, dict) else body
        assert isinstance(decks, list) and len(decks) == 4, f"expected 4 decks, got {len(decks)}"
        m = requests.get(f"{API}/auth/me", headers=_auth(tok), timeout=15)
        assert m.status_code == 200
        m_body = m.json()
        m_u = m_body.get("user", m_body)
        assert "email" in m_u
