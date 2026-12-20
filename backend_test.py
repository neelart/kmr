"""
Kamoraa Iteration 4 backend validation tests.
Runs end-to-end against the deployed backend using EXPO_PUBLIC_BACKEND_URL.
"""
import os
import sys
import time
import json
from datetime import datetime, timezone, timedelta

import requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://kamoraa-bond--8sb141gy.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"

A_EMAIL = "partnera@kamoraa.com"
B_EMAIL = "partnerb@kamoraa.com"
PW = "Admin@1a"
ADMIN_USER = "Admin"
ADMIN_PW = "Admin@1a"

results = []  # (name, ok, detail)


def record(name, ok, detail=""):
    results.append((name, ok, detail))
    marker = "PASS" if ok else "FAIL"
    print(f"[{marker}] {name}  {detail}")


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


def delete(path, token=None, **kwargs):
    h = kwargs.pop("headers", {}) or {}
    if token:
        h["Authorization"] = f"Bearer {token}"
    return requests.delete(f"{API}{path}", headers=h, timeout=30, **kwargs)


def login(email, pw):
    r = post("/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text[:200]}"
    return r.json()["token"]


def admin_login():
    r = post("/auth/admin-login", json={"username": ADMIN_USER, "password": ADMIN_PW})
    assert r.status_code == 200, f"admin-login failed: {r.status_code} {r.text[:200]}"
    return r.json()["token"]


def section(t):
    print("\n" + "=" * 72)
    print(t)
    print("=" * 72)


def main():
    print(f"Base API: {API}")
    try:
        TA = login(A_EMAIL, PW)
        TB = login(B_EMAIL, PW)
        TADMIN = admin_login()
    except Exception as e:
        record("AUTH bootstrap", False, str(e))
        summary()
        return

    record("Login Partner A", True, "")
    record("Login Partner B", True, "")
    record("Admin login", True, "")

    # ---------- 1. Love Task system ----------
    section("1. Love Task system")
    r = get("/tasks", TA)
    tasks = r.json().get("tasks", []) if r.ok else []
    record("GET /tasks returns seeded tasks", r.ok and len(tasks) > 0, f"count={len(tasks)} status={r.status_code}")

    r = get("/tasks/today", TA)
    today_task = None
    if r.ok:
        j = r.json()
        today_task = j.get("task")
        record("GET /tasks/today returns a task", today_task is not None, f"task={today_task and today_task.get('title')}")
    else:
        record("GET /tasks/today returns a task", False, r.text[:200])

    # Accept a task (use today's task)
    assignment_id = None
    if today_task:
        r = post("/tasks/accept", TA, json={"task_id": today_task["id"]})
        if r.ok and r.json().get("assignment"):
            a = r.json()["assignment"]
            assignment_id = a["id"]
            record("POST /tasks/accept creates assignment accepted",
                   a["status"] in ("accepted",),
                   f"status={a['status']} id={assignment_id}")
        else:
            record("POST /tasks/accept creates assignment accepted", False, r.text[:200])

    # skip
    if assignment_id:
        r = patch(f"/tasks/assignments/{assignment_id}", TA, json={"action": "skip"})
        if r.ok:
            a = r.json().get("assignment")
            record("PATCH skip -> status skipped", a and a.get("status") == "skipped", f"status={a and a.get('status')}")
        else:
            record("PATCH skip -> status skipped", False, r.text[:200])

    # Accept a different task for reschedule
    resched_id = None
    if len(tasks) >= 2:
        # pick the first task whose id differs from today's
        alt_task = next((t for t in tasks if not today_task or t["id"] != today_task["id"]), tasks[0])
        r = post("/tasks/accept", TA, json={"task_id": alt_task["id"]})
        if r.ok:
            resched_id = r.json()["assignment"]["id"]
            r2 = patch(f"/tasks/assignments/{resched_id}", TA, json={"action": "reschedule"})
            if r2.ok:
                a = r2.json().get("assignment")
                expected = (datetime.now(timezone.utc) + timedelta(days=1)).strftime("%Y-%m-%d")
                ok = a and a.get("status") == "rescheduled" and a.get("scheduled_for") == expected
                record("PATCH reschedule advances scheduled_for by 1 day", ok,
                       f"status={a and a.get('status')} scheduled_for={a and a.get('scheduled_for')} expected={expected}")
            else:
                record("PATCH reschedule advances scheduled_for by 1 day", False, r2.text[:200])
        else:
            record("Accept alt task for reschedule", False, r.text[:200])

    # Accept again, mark complete - use different date
    complete_id = None
    if tasks:
        tomorrow = (datetime.now(timezone.utc) + timedelta(days=2)).strftime("%Y-%m-%d")
        r = post("/tasks/accept", TA, json={"task_id": tasks[0]["id"], "scheduled_for": tomorrow})
        if r.ok:
            complete_id = r.json()["assignment"]["id"]
            r2 = patch(f"/tasks/assignments/{complete_id}", TA, json={"action": "complete"})
            if r2.ok:
                a = r2.json().get("assignment")
                record("PATCH complete -> status completed", a and a.get("status") == "completed",
                       f"status={a and a.get('status')}")
            else:
                record("PATCH complete -> status completed", False, r2.text[:200])
        else:
            record("Accept task for complete", False, r.text[:200])

    # Upcoming includes rescheduled
    r = get("/tasks/upcoming", TA)
    if r.ok:
        ups = r.json().get("upcoming", [])
        ids = {u.get("id") for u in ups}
        ok = resched_id is None or (resched_id in ids)
        record("GET /tasks/upcoming includes rescheduled", ok, f"upcoming_count={len(ups)}")
    else:
        record("GET /tasks/upcoming includes rescheduled", False, r.text[:200])

    # ---------- 2. Couple chat + notifications ----------
    section("2. Couple chat + notifications")
    # Baseline unread for B
    r = get("/notifications", TB)
    base_unread_b = r.json().get("unread", 0) if r.ok else 0

    msg_body = "hello love — test " + datetime.now(timezone.utc).isoformat()
    r = post("/chat/messages", TA, json={"body": msg_body})
    record("Partner A POST /chat/messages", r.ok, f"status={r.status_code}")
    sent_msg_id = r.json().get("message", {}).get("id") if r.ok else None
    sent_msg_ts = r.json().get("message", {}).get("created_at") if r.ok else None

    r = get("/chat/messages", TB)
    if r.ok:
        msgs = r.json().get("messages", [])
        ok = any(m.get("id") == sent_msg_id for m in msgs) if sent_msg_id else False
        record("Partner B GET /chat/messages sees the message", ok, f"count={len(msgs)}")
    else:
        record("Partner B GET /chat/messages sees the message", False, r.text[:200])

    # Notifications for B should include a new unread chat entry
    time.sleep(0.3)
    r = get("/notifications", TB)
    if r.ok:
        notifs = r.json().get("notifications", [])
        chat_notifs = [n for n in notifs if n.get("kind") == "chat" and n.get("ref_id") == sent_msg_id]
        unread_now = r.json().get("unread", 0)
        record("Partner B /notifications includes unread chat entry", len(chat_notifs) >= 1 and unread_now > base_unread_b,
               f"chat_matched={len(chat_notifs)} unread={unread_now} base={base_unread_b}")
    else:
        record("Partner B /notifications includes unread chat entry", False, r.text[:200])

    # since filter
    if sent_msg_ts:
        # Send a second message, then query since first ts
        msg2 = "second msg " + datetime.now(timezone.utc).isoformat()
        r2 = post("/chat/messages", TA, json={"body": msg2})
        new_id = r2.json().get("message", {}).get("id") if r2.ok else None
        r3 = get("/chat/messages", TB, params={"since": sent_msg_ts})
        if r3.ok:
            msgs = r3.json().get("messages", [])
            ids = {m["id"] for m in msgs}
            # Should include the newer msg, NOT the first msg
            ok = (new_id in ids) and (sent_msg_id not in ids)
            record("GET /chat/messages?since filter returns only newer", ok, f"returned={len(msgs)}")
        else:
            record("GET /chat/messages?since filter returns only newer", False, r3.text[:200])

    # ---------- 3. Calendar ----------
    section("3. Memory calendar")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    r = post("/calendar", TA, json={"title": "Our Anniversary", "date": today, "category": "anniversary", "note": "celebrate"})
    ev = r.json().get("event") if r.ok else None
    record("Partner A POST /calendar", r.ok and ev is not None, f"status={r.status_code}")
    event_id = ev["id"] if ev else None

    r = get("/calendar", TB)
    if r.ok:
        evs = r.json().get("events", [])
        ok = any(e.get("id") == event_id for e in evs) if event_id else False
        record("Partner B sees the shared calendar event", ok, f"count={len(evs)}")
    else:
        record("Partner B sees the shared calendar event", False, r.text[:200])

    if event_id:
        r = delete(f"/calendar/{event_id}", TA)
        record("DELETE /calendar/{id} as author", r.ok, f"status={r.status_code}")
        r = get("/calendar", TB)
        still = any(e.get("id") == event_id for e in r.json().get("events", [])) if r.ok else True
        record("After delete, calendar no longer returns event", not still, "")

    # ---------- 4. Love analytics ----------
    section("4. Love analytics")
    r = get("/analytics/love", TA)
    if r.ok:
        j = r.json()
        needed = {"tasks_completed_week", "active_days_week", "notebook_entries", "message"}
        ok = needed.issubset(j.keys()) and isinstance(j.get("message"), str)
        record("GET /analytics/love has required keys", ok, f"keys={list(j.keys())}")
    else:
        record("GET /analytics/love has required keys", False, r.text[:200])

    # ---------- 5. Learning hub ----------
    section("5. Learning hub + admin CRUD")
    r = get("/learning", TA)
    base_learning = r.json().get("playlists", []) if r.ok else []
    record("GET /learning returns list of enabled playlists", r.ok and len(base_learning) > 0, f"count={len(base_learning)}")

    # Admin create
    # NB: model fields are title/category/youtube_url/is_active
    create_body = {
        "title": "Test Mindfulness Sessions",
        "description": "auto-test",
        "category": "wellness",
        "youtube_url": "https://www.youtube.com/playlist?list=PLtest",
        "thumbnail_url": "",
        "is_active": True,
    }
    r = post("/admin/learning", TADMIN, json=create_body)
    new_pl = r.json().get("playlist") if r.ok else None
    record("Admin POST /admin/learning creates playlist", r.ok and new_pl is not None, f"status={r.status_code}")
    pl_id = new_pl["id"] if new_pl else None

    if pl_id:
        # Verify user GET shows it
        r = get("/learning", TA)
        shows = any(p.get("id") == pl_id for p in r.json().get("playlists", []))
        record("User /learning shows newly created enabled playlist", shows, "")

        # Toggle is_active=False via PATCH (needs full body per LearningPlaylistIn)
        disable_body = {**create_body, "is_active": False}
        r = patch(f"/admin/learning/{pl_id}", TADMIN, json=disable_body)
        record("PATCH /admin/learning toggles is_active=false", r.ok, f"status={r.status_code}")
        # User list should hide it
        r = get("/learning", TA)
        hidden = not any(p.get("id") == pl_id for p in r.json().get("playlists", []))
        record("GET /learning hides disabled playlist", hidden, "")

        # Delete
        r = delete(f"/admin/learning/{pl_id}", TADMIN)
        record("DELETE /admin/learning/{id}", r.ok, f"status={r.status_code}")

    # ---------- 6. Love notebook ----------
    section("6. Love notebook")
    r = post("/notebook", TA, json={"title": "note", "body": "A sweet memory"})
    nb = r.json().get("entry") if r.ok else None
    record("POST /notebook creates entry", r.ok and nb is not None, f"status={r.status_code}")
    nb_id = nb["id"] if nb else None

    r = get("/notebook", TA)
    found = any(n.get("id") == nb_id for n in r.json().get("entries", [])) if r.ok and nb_id else False
    record("GET /notebook returns it", found, "")

    if nb_id:
        r = delete(f"/notebook/{nb_id}", TA)
        record("DELETE /notebook/{id} as author works", r.ok, f"status={r.status_code}")

    # ---------- 7. Notifications read-all ----------
    section("7. Notifications")
    r = get("/notifications", TB)
    if r.ok:
        shape_ok = "notifications" in r.json() and "unread" in r.json()
        record("GET /notifications returns {notifications, unread}", shape_ok, f"unread={r.json().get('unread')}")
    else:
        record("GET /notifications returns {notifications, unread}", False, r.text[:200])

    r = post("/notifications/read-all", TB)
    record("POST /notifications/read-all", r.ok, f"status={r.status_code}")
    r = get("/notifications", TB)
    unread_after = r.json().get("unread", -1) if r.ok else -1
    record("Unread count is 0 after read-all", unread_after == 0, f"unread_after={unread_after}")

    # ---------- 8. Admin order status -> notification ----------
    section("8. Admin order status -> user notification")
    # Need at least one product
    r = get("/store/products", TA)
    prods = r.json().get("products", []) if r.ok else []
    if not prods:
        record("Get store products", False, "No products")
    else:
        prod = prods[0]
        r = post("/orders", TA, json={
            "items": [{"product_id": prod["id"], "quantity": 1}],
            "payment_method": "cod",
            "shipping_address": {"name": "Partner A", "city": "Mumbai"},
        })
        order = r.json().get("order") if r.ok else None
        record("Partner A POST /orders", r.ok and order is not None, f"status={r.status_code}")
        order_id = order["id"] if order else None

        if order_id:
            # Baseline unread
            r = get("/notifications", TA)
            baseline = r.json().get("unread", 0) if r.ok else 0

            r = patch(f"/admin/orders/{order_id}", TADMIN, json={"status": "shipped"})
            record("Admin PATCH /admin/orders/{id} status=shipped", r.ok, f"status={r.status_code}")

            time.sleep(0.3)
            r = get("/notifications", TA)
            notifs = r.json().get("notifications", []) if r.ok else []
            order_notifs = [n for n in notifs if n.get("kind") == "order" and n.get("ref_id") == order_id]
            has_shipped_word = any("shipped" in (n.get("title", "") + n.get("body", "")).lower() for n in order_notifs)
            record("Partner A gets kind='order' notification with ref_id + 'shipped' text",
                   len(order_notifs) >= 1 and has_shipped_word,
                   f"matched={len(order_notifs)} has_word={has_shipped_word}")

    # ---------- 9. Admin tasks CRUD ----------
    section("9. Admin tasks CRUD")
    t_body = {
        "title": "QA Test Task",
        "description": "auto-created",
        "category": "playful",
        "estimated_minutes": 15,
        "media_url": "",
        "is_active": True,
        "steps": [
            {"title": "Step 1", "partner_a_instruction": "A does 1", "partner_b_instruction": "B does 1"},
            {"title": "Step 2", "partner_a_instruction": "A does 2", "partner_b_instruction": "B does 2"},
        ],
    }
    r = post("/admin/tasks", TADMIN, json=t_body)
    new_t = r.json().get("task") if r.ok else None
    record("Admin POST /admin/tasks creates task", r.ok and new_t is not None, f"status={r.status_code}")
    new_tid = new_t["id"] if new_t else None

    if new_tid:
        upd_body = {**t_body, "title": "QA Updated"}
        r = patch(f"/admin/tasks/{new_tid}", TADMIN, json=upd_body)
        updated = r.json().get("task", {}) if r.ok else {}
        record("Admin PATCH /admin/tasks/{id} updates", r.ok and updated.get("title") == "QA Updated",
               f"status={r.status_code} title={updated.get('title')}")

        r = delete(f"/admin/tasks/{new_tid}", TADMIN)
        record("Admin DELETE /admin/tasks/{id}", r.ok, f"status={r.status_code}")

    summary()


def summary():
    print("\n" + "=" * 72)
    print("SUMMARY")
    print("=" * 72)
    passed = sum(1 for _, ok, _ in results if ok)
    failed = sum(1 for _, ok, _ in results if not ok)
    for name, ok, detail in results:
        sym = "PASS" if ok else "FAIL"
        print(f"  [{sym}] {name} — {detail}")
    print(f"\nTotal: {passed} passed, {failed} failed, {len(results)} checks")
    sys.exit(0 if failed == 0 else 1)


if __name__ == "__main__":
    main()
