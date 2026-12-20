"""
Kamoraa Iteration 5 backend validation.
Scenarios A–I from the latest agent_communication in /app/test_result.md.
"""
import os
import sys
import time
from datetime import datetime, timezone, timedelta

import requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://kamoraa-bond--8sb141gy.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"

A_EMAIL = "partnera@kamoraa.com"
B_EMAIL = "partnerb@kamoraa.com"
PW = "Admin@1a"
ADMIN_USER = "Admin"
ADMIN_PW = "Admin@1a"
ORIGIN_URL = "https://kamoraa.app"

results = []
failures = []


def record(name, ok, detail=""):
    results.append((name, ok, detail))
    marker = "PASS" if ok else "FAIL"
    print(f"[{marker}] {name}  {detail}")
    if not ok:
        failures.append((name, detail))


def post(path, token=None, **kwargs):
    h = kwargs.pop("headers", {}) or {}
    if token:
        h["Authorization"] = f"Bearer {token}"
    return requests.post(f"{API}{path}", headers=h, timeout=30, **kwargs)


def get(path, token=None, **kwargs):
    h = kwargs.pop("headers", {}) or {}
    if token:
        h["Authorization"] = f"Bearer {token}"
    return requests.get(f"{API}{path}", headers=h, timeout=30, **kwargs)


def patch(path, token=None, **kwargs):
    h = kwargs.pop("headers", {}) or {}
    if token:
        h["Authorization"] = f"Bearer {token}"
    return requests.patch(f"{API}{path}", headers=h, timeout=30, **kwargs)


def put(path, token=None, **kwargs):
    h = kwargs.pop("headers", {}) or {}
    if token:
        h["Authorization"] = f"Bearer {token}"
    return requests.put(f"{API}{path}", headers=h, timeout=30, **kwargs)


def delete(path, token=None, **kwargs):
    h = kwargs.pop("headers", {}) or {}
    if token:
        h["Authorization"] = f"Bearer {token}"
    return requests.delete(f"{API}{path}", headers=h, timeout=30, **kwargs)


def login(email, pw):
    r = post("/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, f"login {email} {r.status_code} {r.text[:200]}"
    return r.json()["token"]


def admin_login():
    r = post("/auth/admin-login", json={"username": ADMIN_USER, "password": ADMIN_PW})
    assert r.status_code == 200, f"admin login {r.status_code} {r.text[:200]}"
    return r.json()["token"]


# ---------------- Setup tokens ----------------
print(f"BASE={BASE}\nAPI={API}\n")
try:
    tokA = login(A_EMAIL, PW)
    tokB = login(B_EMAIL, PW)
    tokAdmin = admin_login()
    print("Logged in A/B/Admin")
except AssertionError as e:
    print(f"AUTH FAIL: {e}")
    sys.exit(1)


# ============================================================
# A. Plans v2 & subscription checkout
# ============================================================
print("\n=== A. Subscription plans + checkout ===")
r = get("/subscription/plans-v2", tokA)
ok = r.status_code == 200
tiers = r.json().get("tiers", []) if ok else []
tier_keys = [t.get("tier") for t in tiers]
required = {"free_love", "pro_love", "unlimited_love", "kamasutra"}
has_all = required.issubset(set(tier_keys))
record("A1 GET /subscription/plans-v2 returns all 4 tiers", ok and has_all, f"status={r.status_code} tiers={tier_keys}")

# Validate pricing.monthly.plan + yearly.plan + savings_pct for paid plans
pl = {t["tier"]: t for t in tiers}
try:
    pro_m = pl["pro_love"]["pricing"]["monthly"]["plan"]
    pro_y = pl["pro_love"]["pricing"]["yearly"]["plan"]
    unl_m = pl["unlimited_love"]["pricing"]["monthly"]["plan"]
    unl_y = pl["unlimited_love"]["pricing"]["yearly"]["plan"]
    sv_pro = pl["pro_love"]["pricing"].get("savings_pct", 0)
    sv_unl = pl["unlimited_love"]["pricing"].get("savings_pct", 0)
    ok = (
        pro_m == "pro_love_monthly" and pro_y == "pro_love_yearly"
        and unl_m == "unlimited_love_monthly" and unl_y == "unlimited_love_yearly"
        and sv_pro > 0 and sv_unl > 0
    )
    record("A2 Plan codes + positive savings_pct", ok, f"pro_m={pro_m},pro_y={pro_y},unl_m={unl_m},unl_y={unl_y},sv_pro={sv_pro},sv_unl={sv_unl}")
except Exception as e:
    record("A2 Plan codes + positive savings_pct", False, f"parse error {e}")

# Stripe checkout for pro_love_yearly
r = post("/subscription/stripe/checkout", tokA, json={"plan": "pro_love_yearly", "origin_url": ORIGIN_URL})
ok = r.status_code == 200 and "url" in r.json() and "session_id" in r.json()
stripe_session = r.json().get("session_id") if ok else None
record("A3 POST /subscription/stripe/checkout pro_love_yearly", ok, f"status={r.status_code} body={r.text[:200]}")

if stripe_session:
    r2 = get(f"/subscription/stripe/status/{stripe_session}", tokA)
    ok2 = r2.status_code == 200
    record("A4 GET /subscription/stripe/status/{session_id}", ok2, f"status={r2.status_code} body={r2.text[:200]}")

# Razorpay create-order unlimited_love_monthly + verify
r = post("/subscription/razorpay/create-order", tokA, json={"plan": "unlimited_love_monthly"})
ok = r.status_code == 200 and r.json().get("order_id")
rp_order = r.json().get("order_id") if ok else None
record("A5 POST /subscription/razorpay/create-order unlimited_love_monthly", ok, f"status={r.status_code} mode={r.json().get('mode') if ok else ''}")

if rp_order:
    r = post("/subscription/razorpay/verify", tokA, json={"order_id": rp_order, "payment_id": "pay_mock_unl_1"})
    ok = r.status_code == 200 and r.json().get("ok")
    record("A6 POST /subscription/razorpay/verify → ok (unlimited)", ok, f"status={r.status_code} body={r.text[:200]}")
    # Confirm tier
    me = get("/auth/me", tokA).json().get("user", {})
    tier_now = me.get("subscription_tier")
    record("A7 subscription_tier='unlimited_love' after verify", tier_now == "unlimited_love", f"tier={tier_now}")

# Now buy pro_love_monthly and confirm tier switches
r = post("/subscription/razorpay/create-order", tokA, json={"plan": "pro_love_monthly"})
rp_order2 = r.json().get("order_id") if r.status_code == 200 else None
if rp_order2:
    r = post("/subscription/razorpay/verify", tokA, json={"order_id": rp_order2, "payment_id": "pay_mock_pro_1"})
    ok = r.status_code == 200
    me = get("/auth/me", tokA).json().get("user", {})
    tier_now = me.get("subscription_tier")
    record("A8 Re-verify pro_love_monthly switches tier to 'pro_love'", ok and tier_now == "pro_love", f"tier={tier_now}")
else:
    record("A8 Re-verify pro_love_monthly switches tier to 'pro_love'", False, "could not create rp order")


# ============================================================
# B. Admin Stripe settings
# ============================================================
print("\n=== B. Admin Stripe settings ===")
r = get("/admin/settings/stripe", tokAdmin)
ok = r.status_code == 200 and set(["api_key_preview", "enabled", "env_fallback_present", "lib_available"]).issubset(r.json().keys())
record("B1 GET /admin/settings/stripe returns required keys", ok, f"status={r.status_code} body={r.text[:200]}")

r = put("/admin/settings/stripe", tokAdmin, json={"api_key": "sk_test_dummy", "enabled": True})
ok = r.status_code == 200
record("B2 PUT admin stripe with sk_test_dummy", ok, f"status={r.status_code}")

r = get("/admin/settings/stripe", tokAdmin)
preview = r.json().get("api_key_preview", "") if r.status_code == 200 else ""
ok = preview.startswith("sk_tes") or preview.startswith("sk_test")
record("B3 GET admin stripe preview reflects stored key", ok, f"preview={preview}")

# Reset
r = put("/admin/settings/stripe", tokAdmin, json={"api_key": "", "enabled": True})
ok = r.status_code == 200
record("B4 Reset admin stripe (empty api_key)", ok, f"status={r.status_code}")


# ============================================================
# C. User energy_role
# ============================================================
print("\n=== C. energy_role ===")
r = patch("/auth/me", tokA, json={"energy_role": "masculine"})
ok = r.status_code == 200 and r.json().get("user", {}).get("energy_role") == "masculine"
record("C1 PATCH /auth/me energy_role=masculine", ok, f"status={r.status_code} body={r.text[:200]}")

r = get("/auth/me", tokA)
ok = r.status_code == 200 and r.json().get("user", {}).get("energy_role") == "masculine"
record("C2 GET /auth/me returns energy_role", ok, f"energy_role={r.json().get('user',{}).get('energy_role')}")

r = patch("/auth/me", tokA, json={"energy_role": "neither"})
ok = r.status_code == 422
record("C3 Invalid energy_role='neither' → 422", ok, f"status={r.status_code} body={r.text[:200]}")


# ============================================================
# D. Product payment: Stripe + Razorpay
# ============================================================
print("\n=== D. Product payments ===")
r = get("/store/products", tokA)
products = r.json().get("products", []) if r.status_code == 200 else []
prod = products[0] if products else None
if not prod:
    record("D0 Has at least one store product", False, "no products")
else:
    record("D0 Has at least one store product", True, f"product_id={prod['id']} name={prod.get('name')}")

    # Stripe product checkout
    payload = {"items": [{"product_id": prod["id"], "quantity": 1}], "origin_url": ORIGIN_URL, "shipping_address": {"name": "A Partner", "line1": "12 Love Lane", "city": "Mumbai", "pincode": "400001"}}
    r = post("/orders/stripe-checkout", tokA, json=payload)
    ok = r.status_code == 200 and r.json().get("session_id") and r.json().get("url") and r.json().get("order_id")
    stripe_sess = r.json().get("session_id") if ok else None
    record("D1 POST /orders/stripe-checkout", ok, f"status={r.status_code} body={r.text[:200]}")

    if stripe_sess:
        r = get(f"/orders/stripe-status/{stripe_sess}", tokA)
        ok = r.status_code == 200
        record("D2 GET /orders/stripe-status/{session_id}", ok, f"status={r.status_code} body={r.text[:200]}")

    # Razorpay create-order
    r = post("/orders/razorpay/create-order", tokA, json=payload)
    ok = r.status_code == 200 and r.json().get("order_id") and r.json().get("kamoraa_order_id")
    data = r.json() if ok else {}
    rp_oid = data.get("order_id")
    kam_oid = data.get("kamoraa_order_id")
    mode = data.get("mode")
    record("D3 POST /orders/razorpay/create-order", ok, f"status={r.status_code} mode={mode} kam_oid={kam_oid}")
    record("D4 Razorpay mode='mock' when no admin keys", mode == "mock", f"mode={mode}")

    if rp_oid and kam_oid:
        r = post("/orders/razorpay/verify", tokA, json={"order_id": rp_oid, "payment_id": "pay_mock_123"})
        ok = r.status_code == 200 and r.json().get("ok")
        record("D5 POST /orders/razorpay/verify → ok", ok, f"status={r.status_code} body={r.text[:200]}")

        r = get(f"/orders/{kam_oid}", tokA)
        order = r.json().get("order", {}) if r.status_code == 200 else {}
        ok = order.get("payment_status") == "paid" and order.get("status") == "processing"
        record("D6 Order becomes payment_status=paid, status=processing", ok, f"order={order.get('payment_status')}/{order.get('status')}")

        # Check notification
        r = get("/notifications", tokA)
        notifs = r.json().get("notifications", []) if r.status_code == 200 else []
        matches = [n for n in notifs if n.get("kind") == "order" and n.get("ref_id") == kam_oid and "payment" in (n.get("title", "").lower() + n.get("body", "").lower())]
        record("D7 Notification kind='order' payment-received for Partner A", len(matches) > 0, f"found={len(matches)} total_notifs={len(notifs)}")


# ============================================================
# E. Task step sync + partner assignment
# ============================================================
print("\n=== E. Task step sync ===")
r = get("/tasks/today", tokA)
ok = r.status_code == 200 and "task" in r.json() and "assignment" in r.json() and "partner_assignment" in r.json()
td = r.json() if r.status_code == 200 else {}
task = td.get("task")
record("E1 GET /tasks/today returns task, assignment, partner_assignment keys", ok, f"keys={list(td.keys())}")

if task:
    steps = task.get("steps", [])
    step_id = steps[0].get("id") if steps else None
    task_id = task["id"]

    # Accept for both partners today
    r1 = post("/tasks/accept", tokA, json={"task_id": task_id})
    r2 = post("/tasks/accept", tokB, json={"task_id": task_id})
    ok = r1.status_code == 200 and r2.status_code == 200
    A_asg_id = r1.json().get("assignment", {}).get("id") if ok else None
    record("E2 Both partners accept today's task", ok and bool(A_asg_id), f"A={r1.status_code} B={r2.status_code} A_asg={A_asg_id}")

    if A_asg_id and step_id:
        # Clean prior state on BOTH assignments so the sync separation test is meaningful
        post(f"/tasks/assignments/{A_asg_id}/check-step", tokA, json={"step_id": step_id, "done": False})
        # B uncheck same step on their own assignment
        prog0 = get(f"/tasks/{task_id}/progress", tokB).json()
        B_asg_id = (prog0.get("mine") or {}).get("id")
        if B_asg_id:
            post(f"/tasks/assignments/{B_asg_id}/check-step", tokB, json={"step_id": step_id, "done": False})

        r = post(f"/tasks/assignments/{A_asg_id}/check-step", tokA, json={"step_id": step_id, "done": True})
        ok = r.status_code == 200 and step_id in (r.json().get("assignment", {}).get("completed_step_ids") or [])
        record("E3 check-step sets step_id as completed for A", ok, f"status={r.status_code} body={r.text[:200]}")

        r = get(f"/tasks/{task_id}/progress", tokA)
        ok = r.status_code == 200
        prog = r.json() if ok else {}
        mine_list = (prog.get("mine") or {}).get("completed_step_ids") or []
        partner_list = (prog.get("partner") or {}).get("completed_step_ids") or []
        mine_ok = step_id in mine_list
        partner_ok = step_id not in partner_list
        record("E4 /tasks/{id}/progress mine has step, partner does NOT", mine_ok and partner_ok, f"mine={mine_list} partner={partner_list}")


# ============================================================
# F. Notebook edit + sync
# ============================================================
print("\n=== F. Notebook ===")
# Clean prior notes for clarity (don't delete; just use unique markers)
marker_priv = f"ITER5-PRIV-{int(time.time())}"
marker_shared = f"ITER5-SHARED-{int(time.time())}"

r = post("/notebook", tokA, json={"body": marker_priv, "sync_with_partner": False})
ok = r.status_code == 200
priv_id = r.json().get("entry", {}).get("id") if ok else None
record("F1 POST /notebook sync_with_partner=false as A", ok, f"status={r.status_code}")

r = post("/notebook", tokA, json={"body": marker_shared, "sync_with_partner": True})
ok = r.status_code == 200
shared_id = r.json().get("entry", {}).get("id") if ok else None
record("F2 POST /notebook sync_with_partner=true as A", ok, f"status={r.status_code}")

# B should NOT see priv, should see shared
r = get("/notebook", tokB)
entries = r.json().get("entries", []) if r.status_code == 200 else []
bodies = [e.get("body", "") for e in entries]
sees_priv = marker_priv in bodies
sees_shared = marker_shared in bodies
record("F3 Partner B does NOT see private note", not sees_priv, f"sees_priv={sees_priv}")
record("F4 Partner B SEES shared note", sees_shared, f"sees_shared={sees_shared}")

# PATCH as author works
if priv_id:
    r = patch(f"/notebook/{priv_id}", tokA, json={"body": marker_priv + "-edited"})
    ok = r.status_code == 200 and r.json().get("entry", {}).get("body", "").endswith("-edited")
    record("F5 PATCH /notebook/{id} as author edits body", ok, f"status={r.status_code} body={r.text[:200]}")

    # Non-author cannot edit
    r = patch(f"/notebook/{priv_id}", tokB, json={"body": "hacked"})
    ok = r.status_code == 403
    record("F6 PATCH /notebook/{id} as non-author → 403", ok, f"status={r.status_code}")


# ============================================================
# G. Calendar edit + reminder + sync
# ============================================================
print("\n=== G. Calendar ===")
cal_title = f"ITER5-{int(time.time())}"
payload = {"title": cal_title, "date": "2025-12-25", "reminder_at": "2025-12-25T09:00:00Z", "sync_with_partner": False, "category": "reminder"}
r = post("/calendar", tokA, json=payload)
ok = r.status_code == 200
evt_id = r.json().get("event", {}).get("id") if ok else None
record("G1 POST /calendar w/ reminder_at + sync=false", ok, f"status={r.status_code}")

# B should not see it
r = get("/calendar", tokB)
events = r.json().get("events", []) if r.status_code == 200 else []
titles = [e.get("title", "") for e in events]
record("G2 Partner B does NOT see private event", cal_title not in titles, f"sees={cal_title in titles}")

# PATCH by author
if evt_id:
    r = patch(f"/calendar/{evt_id}", tokA, json={"title": cal_title + "-edit", "date": "2025-12-26", "reminder_at": "2025-12-26T10:00:00Z"})
    ev = r.json().get("event", {}) if r.status_code == 200 else {}
    ok = (
        r.status_code == 200
        and ev.get("title", "").endswith("-edit")
        and ev.get("date") == "2025-12-26"
        and ev.get("reminder_at", "").startswith("2025-12-26")
    )
    record("G3 PATCH /calendar/{id} updates title/date/reminder_at", ok, f"status={r.status_code} ev={ev}")


# ============================================================
# H. Daily-feed partner differentiation
# ============================================================
print("\n=== H. Daily-feed partner differentiation ===")
r = get("/daily-feed", tokA)
data = r.json() if r.status_code == 200 else {}
ok = r.status_code == 200 and "today" in data and "partner_today" in data and "feed" in data
record("H1 GET /daily-feed returns today/partner_today/feed", ok, f"keys={list(data.keys())}")

feed_len = len(data.get("feed", []) or [])
tid = (data.get("today") or {}).get("id") if data.get("today") else None
pid = (data.get("partner_today") or {}).get("id") if data.get("partner_today") else None
if feed_len >= 2:
    record("H2 partner_today.id != today.id when feed >=2", tid != pid and tid and pid, f"today={tid} partner={pid} feed_len={feed_len}")
else:
    record("H2 partner_today.id != today.id when feed >=2", True, f"skipped (feed_len={feed_len})")


# ============================================================
# I. Analytics positive tone
# ============================================================
print("\n=== I. Analytics tone ===")
r = get("/analytics/love", tokA)
msg = r.json().get("message", "") if r.status_code == 200 else ""
bad = "fresh page" in msg.lower() or "gentle rhythm" in msg.lower()
ok = r.status_code == 200 and isinstance(msg, str) and len(msg) > 0 and not bad
record("I1 /analytics/love message is positive (no legacy strings)", ok, f"msg='{msg}'")


# ============================================================
# Summary
# ============================================================
print("\n=============== SUMMARY ===============")
passed = sum(1 for _, ok, _ in results if ok)
total = len(results)
print(f"{passed}/{total} passed")
if failures:
    print("\nFAILURES:")
    for name, detail in failures:
        print(f" - {name}: {detail}")
sys.exit(0 if passed == total else 1)
