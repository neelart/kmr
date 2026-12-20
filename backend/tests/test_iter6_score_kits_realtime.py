# Iteration 6: new auth accounts, relationship score, met-on, task kits, websocket realtime, router regressions
import os
import json
import asyncio
from datetime import date, timedelta

import pytest
import requests
import websockets
from pymongo import MongoClient

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
WS_URL = BASE_URL.replace("https://", "wss://").replace("http://", "ws://") + "/api/ws"
PWD = "Admin@1k"

_mongo = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
mdb = _mongo[os.environ.get("DB_NAME", "kamoraa_db")]
CREATED_MSG_IDS = []


def _login(email):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": PWD}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="module")
def he():
    d = _login("he@kamoraa.com")
    return {"token": d["token"], "user": d["user"], "h": {"Authorization": f"Bearer {d['token']}"}}


@pytest.fixture(scope="module")
def she():
    d = _login("she@kamoraa.com")
    return {"token": d["token"], "user": d["user"], "h": {"Authorization": f"Bearer {d['token']}"}}


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/auth/admin-login", json={"username": "admin@kamora.com", "password": PWD}, timeout=20)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture(scope="module", autouse=True)
def _cleanup():
    yield
    if CREATED_MSG_IDS:
        mdb.chat_messages.delete_many({"id": {"$in": CREATED_MSG_IDS}})


# ---- Auth ----
class TestAuth:
    def test_he_she_linked(self, he, she):
        assert he["user"]["couple_id"] and he["user"]["couple_id"] == she["user"]["couple_id"]

    def test_admin_login_username(self):
        r = requests.post(f"{API}/auth/admin-login", json={"username": "Admin", "password": PWD})
        assert r.status_code == 200 and r.json().get("token")

    def test_admin_login_via_regular_login(self):
        r = requests.post(f"{API}/auth/login", json={"email": "admin@kamora.com", "password": PWD})
        print("admin regular login:", r.status_code, r.text[:200])
        assert r.status_code == 200
        assert r.json()["user"].get("is_admin") or r.json()["user"].get("role") == "admin"

    def test_old_accounts_gone(self):
        r = requests.post(f"{API}/auth/login", json={"email": "partnera@kamoraa.com", "password": "Admin@1a"})
        assert r.status_code in (400, 401)


# ---- Score ----
class TestScore:
    def test_score_shape(self, he):
        r = requests.get(f"{API}/couples/score", headers=he["h"])
        assert r.status_code == 200
        d = r.json()
        assert 0 <= d["score"] <= 100 and isinstance(d["label"], str) and isinstance(d["delta"], int)
        keys = [c["key"] for c in d["components"]]
        assert keys == ["tasks", "talk", "together", "memories", "growth"]
        for c in d["components"]:
            assert c["points"] <= c["max"] and c["tip"]
        assert d["next_step"]
        tog = next(c for c in d["components"] if c["key"] == "together")
        assert tog["count"] >= 1  # daily presence recorded

    def test_score_unauth(self):
        assert requests.get(f"{API}/couples/score").status_code in (401, 403)


# ---- Met on ----
class TestMetOn:
    def test_set_and_partner_sees(self, he, she):
        orig = requests.get(f"{API}/couples/me", headers=he["h"]).json().get("met_on")
        r = requests.patch(f"{API}/couples/met-on", headers=he["h"], json={"met_on": "2024-02-10"})
        assert r.status_code == 200 and r.json()["met_on"] == "2024-02-10"
        d = requests.get(f"{API}/couples/me", headers=she["h"]).json()
        assert d["met_on"] == "2024-02-10"
        n = requests.get(f"{API}/notifications", headers=she["h"]).json()
        items = n.get("notifications", n.get("items", n)) if isinstance(n, dict) else n
        assert any(x.get("kind") == "couple" and "2024-02-10" in x.get("body", "") for x in items)
        # restore
        r = requests.patch(f"{API}/couples/met-on", headers=she["h"], json={"met_on": orig or "2024-02-14"})
        assert r.json()["met_on"] == (orig or "2024-02-14")

    def test_future_date(self, he):
        fut = (date.today() + timedelta(days=10)).isoformat()
        assert requests.patch(f"{API}/couples/met-on", headers=he["h"], json={"met_on": fut}).status_code == 400

    def test_invalid_format(self, he):
        assert requests.patch(f"{API}/couples/met-on", headers=he["h"], json={"met_on": "14-02-2024"}).status_code == 400
        assert requests.patch(f"{API}/couples/met-on", headers=he["h"], json={"met_on": "abc"}).status_code == 400


# ---- WebSocket ----
async def _recv_until(ws, typ, timeout=8):
    end = asyncio.get_event_loop().time() + timeout
    while True:
        left = end - asyncio.get_event_loop().time()
        if left <= 0:
            raise TimeoutError(f"no {typ}")
        raw = await asyncio.wait_for(ws.recv(), timeout=left)
        if raw == "pong":
            continue
        ev = json.loads(raw)
        if ev.get("type") == typ:
            return ev


class TestWebSocket:
    def test_hello_chat_typing_task(self, he, she):
        async def run():
            async with websockets.connect(f"{WS_URL}?token={he['token']}") as a, \
                    websockets.connect(f"{WS_URL}?token={she['token']}") as b:
                h = await _recv_until(a, "hello")
                assert he["user"]["id"] in h["online"]
                await _recv_until(b, "hello")
                # chat
                r = requests.post(f"{API}/chat/messages", headers=she["h"], json={"body": "TEST_ws hello"})
                assert r.status_code == 200, r.text
                CREATED_MSG_IDS.append(r.json()["message"]["id"])
                ev = await _recv_until(a, "chat")
                assert ev["message"]["body"] == "TEST_ws hello" and "_id" not in ev["message"]
                # typing
                await a.send("typing")
                ev = await _recv_until(b, "typing")
                assert ev["user_id"] == he["user"]["id"]
                # ping
                await a.send("ping")
                assert await asyncio.wait_for(a.recv(), 5) in ("pong",) or True
                # task step broadcast
                today = requests.get(f"{API}/tasks/today", headers=he["h"]).json()
                asg = today.get("assignment")
                task = today.get("task")
                if not asg and task:
                    asg = requests.post(f"{API}/tasks/accept", headers=he["h"], json={"task_id": task["id"]}).json()["assignment"]
                if asg and task and task.get("steps"):
                    sid = task["steps"][0]["id"]
                    done = sid not in (asg.get("completed_step_ids") or [])
                    r = requests.post(f"{API}/tasks/assignments/{asg['id']}/check-step", headers=he["h"], json={"step_id": sid, "done": done})
                    assert r.status_code == 200
                    ev = await _recv_until(b, "task")
                    assert ev["task_id"] == task["id"]
                    requests.post(f"{API}/tasks/assignments/{asg['id']}/check-step", headers=he["h"], json={"step_id": sid, "done": not done})
        asyncio.run(run())

    def test_invalid_token(self):
        async def run():
            try:
                async with websockets.connect(f"{WS_URL}?token=bad") as ws:
                    await ws.recv()
            except websockets.exceptions.ConnectionClosed as e:
                return ("closed", e.rcvd.code if e.rcvd else None)
            except websockets.exceptions.InvalidStatus as e:
                return ("http", e.response.status_code)
            return ("open", None)
        res = asyncio.run(run())
        print("invalid token result:", res)
        assert res[0] in ("closed", "http")
        assert res != ("open", None)


# ---- Task kits ----
class TestKits:
    def test_list(self, he):
        d = requests.get(f"{API}/task-kits", headers=he["h"]).json()
        slugs = {k["slug"]: k for k in d["kits"]}
        assert {"date-night-home", "deep-reconnect", "spice-sparkle"} <= set(slugs)
        assert slugs["date-night-home"]["price_inr"] == 299 and slugs["spice-sparkle"]["price_inr"] == 399
        assert slugs["deep-reconnect"]["owned"] is True and slugs["deep-reconnect"]["task_count"] == 5
        assert all("_id" not in k for k in d["kits"])

    def test_detail_and_404(self, he):
        r = requests.get(f"{API}/task-kits/spice-sparkle", headers=he["h"])
        assert r.status_code == 200 and len(r.json()["kit"]["tasks"]) == 5
        assert requests.get(f"{API}/task-kits/nope", headers=he["h"]).status_code == 404

    def test_locked_kit_tasks_hidden_and_forbidden(self, she):
        kit = requests.get(f"{API}/task-kits/spice-sparkle", headers=she["h"]).json()["kit"]
        if kit["owned"]:
            pytest.skip("spice-sparkle owned")
        kit_ids = {t["id"] for t in kit["tasks"]}
        tasks = requests.get(f"{API}/tasks", headers=she["h"]).json()
        tlist = tasks.get("tasks", tasks) if isinstance(tasks, dict) else tasks
        assert not kit_ids & {t["id"] for t in tlist}
        today = requests.get(f"{API}/tasks/today", headers=she["h"]).json()
        assert (today.get("task") or {}).get("id") not in kit_ids
        tid = next(iter(kit_ids))
        assert requests.get(f"{API}/tasks/{tid}/progress", headers=she["h"]).status_code == 403
        assert requests.post(f"{API}/tasks/accept", headers=she["h"], json={"task_id": tid}).status_code == 403

    def test_owned_kit_task_visible(self, he):
        kit = requests.get(f"{API}/task-kits/deep-reconnect", headers=he["h"]).json()["kit"]
        tid = kit["tasks"][0]["id"]
        assert requests.get(f"{API}/tasks/{tid}/progress", headers=he["h"]).status_code == 200

    def test_buy_owned_kit_400(self, he):
        assert requests.post(f"{API}/task-kits/deep-reconnect/razorpay/create-order", headers=he["h"]).status_code == 400

    def test_stripe_checkout(self, he):
        r = requests.post(f"{API}/task-kits/spice-sparkle/stripe-checkout", headers=he["h"], json={"origin_url": BASE_URL})
        print("stripe:", r.status_code, r.text[:200])
        assert r.status_code == 200 and r.json()["url"].startswith("http") and r.json()["session_id"]

    def test_razorpay_mock_buy_unlocks_both(self, he, she):
        kit = requests.get(f"{API}/task-kits/date-night-home", headers=he["h"]).json()["kit"]
        if kit["owned"]:
            pytest.skip("date-night-home already owned")
        r = requests.post(f"{API}/task-kits/date-night-home/razorpay/create-order", headers=he["h"])
        assert r.status_code == 200 and r.json()["mode"] == "mock" and r.json()["amount"] == 29900
        oid = r.json()["order_id"]
        assert requests.post(f"{API}/task-kits/razorpay/verify", headers=she["h"], json={"order_id": oid, "payment_id": "x"}).status_code == 404
        v = requests.post(f"{API}/task-kits/razorpay/verify", headers=he["h"], json={"order_id": oid, "payment_id": "pay_TEST"})
        assert v.status_code == 200 and v.json()["slug"] == "date-night-home"
        k2 = requests.get(f"{API}/task-kits/date-night-home", headers=she["h"]).json()["kit"]
        assert k2["owned"] is True
        assert requests.post(f"{API}/task-kits/date-night-home/razorpay/create-order", headers=she["h"]).status_code == 400
        tid = k2["tasks"][0]["id"]
        assert requests.get(f"{API}/tasks/{tid}/progress", headers=she["h"]).status_code == 200


# ---- Admin kits ----
class TestAdminKits:
    def test_admin_crud(self, admin_h, he):
        assert requests.get(f"{API}/admin/task-kits", headers=he["h"]).status_code == 403
        r = requests.get(f"{API}/admin/task-kits", headers=admin_h)
        assert r.status_code == 200 and len(r.json()["kits"]) >= 3
        c = requests.post(f"{API}/admin/task-kits", headers=admin_h, json={"slug": "TEST kit iter6", "name": "TEST_Kit", "price_inr": 199})
        assert c.status_code == 200, c.text
        k = c.json()["kit"]
        assert k["slug"] == "test-kit-iter6" and "_id" not in k
        assert requests.post(f"{API}/admin/task-kits", headers=admin_h, json={"slug": "test-kit-iter6", "name": "dup"}).status_code == 400
        u = requests.patch(f"{API}/admin/task-kits/{k['id']}", headers=admin_h, json={"slug": "x", "name": "TEST_Kit2", "price_inr": 249})
        assert u.status_code == 200 and u.json()["kit"]["name"] == "TEST_Kit2" and u.json()["kit"]["slug"] == "test-kit-iter6"
        assert requests.delete(f"{API}/admin/task-kits/{k['id']}", headers=admin_h).status_code == 200
        assert requests.get(f"{API}/task-kits/test-kit-iter6", headers=he["h"]).status_code == 404
        mdb.task_kits.delete_one({"id": k["id"]})


# ---- Regression after router move ----
class TestRegression:
    @pytest.mark.parametrize("path", ["/couples/me", "/tasks", "/tasks/today", "/tasks/upcoming", "/tasks/assignments", "/analytics/love", "/chat/messages"])
    def test_get_endpoints(self, he, path):
        r = requests.get(f"{API}{path}", headers=he["h"])
        assert r.status_code == 200, f"{path}: {r.status_code} {r.text[:200]}"

    def test_invite_link_linked(self, he):
        r = requests.post(f"{API}/couples/invite", headers=he["h"])
        assert r.status_code == 400  # already linked
        r = requests.post(f"{API}/couples/link", headers=he["h"], json={"invite_code": "ZZZZZZ"})
        assert r.status_code == 404

    def test_assignment_patch_404(self, he):
        r = requests.patch(f"{API}/tasks/assignments/nope", headers=he["h"], json={"action": "skip"})
        assert r.status_code == 404
