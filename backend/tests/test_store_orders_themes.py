"""Iteration 3 backend tests: Store, Orders, Themes, Admin Themes/Products/Orders.
Focus: ONLY new endpoints. Regression: login + /api/decks.
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://kamoraa-bond--8sb141gy.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "he@kamoraa.com"
DEMO_PASSWORD = "Admin@1k"
ADMIN_USERNAME = "Admin"
ADMIN_PASSWORD = "Admin@1k"


# ---- auth helpers ----
def _signup(email: str, password: str = "Admin@1k", name: str = "TEST_User"):
    r = requests.post(f"{API}/auth/signup", json={"name": name, "email": email, "password": password, "role": "partner_a"})
    r.raise_for_status()
    return r.json()["token"]


def _login_demo():
    r = requests.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD})
    r.raise_for_status()
    return r.json()["token"]


def _admin_login():
    r = requests.post(f"{API}/auth/admin-login", json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD})
    r.raise_for_status()
    return r.json()["token"]


@pytest.fixture(scope="module")
def user_token():
    # Fresh user to avoid polluting demo user's unlocked_deck_ids
    email = f"TEST_iter3_{uuid.uuid4().hex[:8]}@example.com"
    return _signup(email)


@pytest.fixture(scope="module")
def demo_token():
    return _login_demo()


@pytest.fixture(scope="module")
def admin_token():
    return _admin_login()


def _H(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


# ---- Theme settings reset fixture ----
@pytest.fixture(scope="module", autouse=True)
def _reset_theme_settings_after(admin_token):
    yield
    # Teardown: restore defaults
    requests.put(
        f"{API}/admin/themes",
        headers=_H(admin_token),
        json={"default_theme": "light_premium", "enabled": ["light_premium", "dark_elegant", "romantic", "minimal"]},
    )


# ============ Store Products ============
class TestStoreProducts:
    def test_list_products_requires_auth(self):
        r = requests.get(f"{API}/store/products")
        assert r.status_code == 401

    def test_list_products(self, user_token):
        r = requests.get(f"{API}/store/products", headers=_H(user_token))
        assert r.status_code == 200
        data = r.json()
        assert "products" in data and "categories" in data
        assert set(data["categories"]) == {"decks", "gifts", "wellness"}
        products = data["products"]
        assert len(products) >= 12, f"Expected ~12 seeded products, got {len(products)}"
        # validate fields
        p = products[0]
        for k in ("id", "name", "category", "price_inr", "image_url", "is_active"):
            assert k in p
        assert "_id" not in p

    def test_filter_by_category_gifts(self, user_token):
        r = requests.get(f"{API}/store/products?category=gifts", headers=_H(user_token))
        assert r.status_code == 200
        products = r.json()["products"]
        assert len(products) >= 1
        assert all(p["category"] == "gifts" for p in products)

    def test_filter_by_category_decks(self, user_token):
        r = requests.get(f"{API}/store/products?category=decks", headers=_H(user_token))
        assert r.status_code == 200
        assert all(p["category"] == "decks" for p in r.json()["products"])

    def test_get_single_product(self, user_token):
        r = requests.get(f"{API}/store/products", headers=_H(user_token))
        pid = r.json()["products"][0]["id"]
        r2 = requests.get(f"{API}/store/products/{pid}", headers=_H(user_token))
        assert r2.status_code == 200
        prod = r2.json()["product"]
        assert prod["id"] == pid

    def test_get_product_not_found(self, user_token):
        r = requests.get(f"{API}/store/products/nonexistent-id", headers=_H(user_token))
        assert r.status_code == 404


# ============ Orders ============
class TestOrders:
    def test_create_order_server_calculates_total(self, user_token):
        # Get a non-deck product
        plist = requests.get(f"{API}/store/products?category=gifts", headers=_H(user_token)).json()["products"]
        product = plist[0]
        payload = {
            "items": [{"product_id": product["id"], "quantity": 2}],
            "payment_method": "cod",
        }
        r = requests.post(f"{API}/orders", headers=_H(user_token), json=payload)
        assert r.status_code == 200, r.text
        order = r.json()["order"]
        expected = float(product["price_inr"]) * 2
        assert abs(order["total"] - expected) < 0.01, f"total mismatch: {order['total']} vs {expected}"
        assert order["status"] == "processing"
        assert order["user_id"]  # set server-side
        assert "_id" not in order

    def test_create_order_empty_cart(self, user_token):
        r = requests.post(f"{API}/orders", headers=_H(user_token), json={"items": []})
        assert r.status_code == 400

    def test_create_order_invalid_product(self, user_token):
        r = requests.post(f"{API}/orders", headers=_H(user_token), json={"items": [{"product_id": "bad-id", "quantity": 1}]})
        assert r.status_code == 400

    def test_list_orders_returns_own_orders_desc(self, user_token):
        # create a second order
        plist = requests.get(f"{API}/store/products?category=wellness", headers=_H(user_token)).json()["products"]
        requests.post(f"{API}/orders", headers=_H(user_token), json={"items": [{"product_id": plist[0]["id"]}]})
        r = requests.get(f"{API}/orders", headers=_H(user_token))
        assert r.status_code == 200
        orders = r.json()["orders"]
        assert len(orders) >= 2
        # desc by created_at
        ts = [o["created_at"] for o in orders]
        assert ts == sorted(ts, reverse=True)

    def test_deck_order_auto_unlocks(self):
        # Fresh user to verify unlocked_deck_ids changes
        email = f"TEST_deckorder_{uuid.uuid4().hex[:8]}@example.com"
        tok = _signup(email)
        # Find a deck product with deck_slug (e.g. blooming)
        plist = requests.get(f"{API}/store/products?category=decks", headers=_H(tok)).json()["products"]
        deck_product = next((p for p in plist if p.get("deck_slug")), None)
        assert deck_product, "Expected at least one deck product with deck_slug"

        # Get decks before
        decks_before = requests.get(f"{API}/decks", headers=_H(tok)).json()["decks"]
        target = next((d for d in decks_before if d["slug"] == deck_product["deck_slug"]), None)
        assert target is not None

        # Place order
        r = requests.post(f"{API}/orders", headers=_H(tok), json={"items": [{"product_id": deck_product["id"]}]})
        assert r.status_code == 200

        # Verify unlocked
        decks_after = requests.get(f"{API}/decks", headers=_H(tok)).json()["decks"]
        target_after = next((d for d in decks_after if d["slug"] == deck_product["deck_slug"]), None)
        assert target_after["is_unlocked"] is True, f"Deck {deck_product['deck_slug']} should be unlocked after order"

    def test_custom_message_accepted_for_customizable(self, user_token):
        plist = requests.get(f"{API}/store/products?category=gifts", headers=_H(user_token)).json()["products"]
        cust = next((p for p in plist if p.get("customizable")), None)
        if not cust:
            pytest.skip("no customizable product seeded")
        r = requests.post(f"{API}/orders", headers=_H(user_token), json={
            "items": [{"product_id": cust["id"], "custom_message": "Forever yours"}]
        })
        assert r.status_code == 200
        order = r.json()["order"]
        assert order["items"][0]["custom_message"] == "Forever yours"


# ============ Themes ============
class TestThemes:
    def test_list_themes_public(self):
        # route is in api router but no Depends on auth
        r = requests.get(f"{API}/themes")
        assert r.status_code == 200
        data = r.json()
        assert "themes" in data and len(data["themes"]) == 4
        keys = {t["key"] for t in data["themes"]}
        assert keys == {"light_premium", "dark_elegant", "romantic", "minimal"}
        assert "default_theme" in data and "enabled" in data
        assert data["default_theme"] in keys

    def test_admin_get_themes(self, admin_token):
        r = requests.get(f"{API}/admin/themes", headers=_H(admin_token))
        assert r.status_code == 200
        data = r.json()
        assert len(data["themes"]) == 4
        assert "default_theme" in data and "enabled" in data

    def test_admin_put_themes_and_reflected_in_public(self, admin_token):
        payload = {"default_theme": "romantic", "enabled": ["light_premium", "romantic"]}
        r = requests.put(f"{API}/admin/themes", headers=_H(admin_token), json=payload)
        assert r.status_code == 200
        assert r.json().get("ok") is True

        # Public GET reflects change
        data = requests.get(f"{API}/themes").json()
        assert data["default_theme"] == "romantic"
        assert set(data["enabled"]) == {"light_premium", "romantic"}

    def test_put_themes_invalid_default_400(self, admin_token):
        r = requests.put(
            f"{API}/admin/themes", headers=_H(admin_token),
            json={"default_theme": "nonexistent", "enabled": ["light_premium"]},
        )
        assert r.status_code == 400

    def test_default_theme_auto_added_to_enabled(self, admin_token):
        # Set default=dark_elegant but omit from enabled list
        r = requests.put(
            f"{API}/admin/themes", headers=_H(admin_token),
            json={"default_theme": "dark_elegant", "enabled": ["minimal"]},
        )
        assert r.status_code == 200
        data = requests.get(f"{API}/themes").json()
        assert data["default_theme"] == "dark_elegant"
        assert "dark_elegant" in data["enabled"]


# ============ Admin Products ============
class TestAdminProducts:
    _created_id = None

    def test_admin_list_products(self, admin_token):
        r = requests.get(f"{API}/admin/products", headers=_H(admin_token))
        assert r.status_code == 200
        assert len(r.json()["products"]) >= 12

    def test_admin_create_patch_delete(self, admin_token):
        payload = {
            "name": "TEST_AdminProduct",
            "category": "gifts",
            "description": "test",
            "price_inr": 123.0,
            "image_url": "",
            "is_active": True,
            "stock": 10,
            "is_premium": False,
            "customizable": False,
        }
        r = requests.post(f"{API}/admin/products", headers=_H(admin_token), json=payload)
        assert r.status_code == 200, r.text
        pid = r.json()["product"]["id"]
        assert pid

        # GET verify persistence via user endpoint
        r2 = requests.get(f"{API}/store/products/{pid}", headers=_H(admin_token))
        assert r2.status_code == 200
        assert r2.json()["product"]["name"] == "TEST_AdminProduct"

        # PATCH
        payload["name"] = "TEST_AdminProduct_Updated"
        payload["price_inr"] = 200.0
        r3 = requests.patch(f"{API}/admin/products/{pid}", headers=_H(admin_token), json=payload)
        assert r3.status_code == 200
        assert r3.json()["product"]["name"] == "TEST_AdminProduct_Updated"
        assert r3.json()["product"]["price_inr"] == 200.0

        # DELETE
        r4 = requests.delete(f"{API}/admin/products/{pid}", headers=_H(admin_token))
        assert r4.status_code == 200

        # Verify deleted
        r5 = requests.get(f"{API}/store/products/{pid}", headers=_H(admin_token))
        assert r5.status_code == 404


# ============ Admin Orders ============
class TestAdminOrders:
    def test_admin_list_orders_with_user_join(self, admin_token, user_token):
        # ensure at least one order exists from user_token fixture
        plist = requests.get(f"{API}/store/products?category=gifts", headers=_H(user_token)).json()["products"]
        requests.post(f"{API}/orders", headers=_H(user_token), json={"items": [{"product_id": plist[0]["id"]}]})

        r = requests.get(f"{API}/admin/orders", headers=_H(admin_token))
        assert r.status_code == 200
        orders = r.json()["orders"]
        assert len(orders) >= 1
        o = orders[0]
        assert "user_name" in o and "user_email" in o

    def test_admin_patch_order_status(self, admin_token, user_token):
        # create one
        plist = requests.get(f"{API}/store/products?category=wellness", headers=_H(user_token)).json()["products"]
        co = requests.post(f"{API}/orders", headers=_H(user_token), json={"items": [{"product_id": plist[0]["id"]}]})
        oid = co.json()["order"]["id"]

        r = requests.patch(f"{API}/admin/orders/{oid}", headers=_H(admin_token), json={"status": "shipped"})
        assert r.status_code == 200
        assert r.json()["order"]["status"] == "shipped"

        # Verify from user's side
        r2 = requests.get(f"{API}/orders/{oid}", headers=_H(user_token))
        assert r2.status_code == 200
        assert r2.json()["order"]["status"] == "shipped"


# ============ RBAC: non-admin 403 ============
class TestRBAC:
    def test_non_admin_products_403(self, user_token):
        r = requests.get(f"{API}/admin/products", headers=_H(user_token))
        assert r.status_code == 403

    def test_non_admin_orders_403(self, user_token):
        r = requests.get(f"{API}/admin/orders", headers=_H(user_token))
        assert r.status_code == 403

    def test_non_admin_themes_get_403(self, user_token):
        r = requests.get(f"{API}/admin/themes", headers=_H(user_token))
        assert r.status_code == 403

    def test_non_admin_themes_put_403(self, user_token):
        r = requests.put(
            f"{API}/admin/themes", headers=_H(user_token),
            json={"default_theme": "light_premium", "enabled": ["light_premium"]},
        )
        assert r.status_code == 403


# ============ Regression ============
class TestRegression:
    def test_demo_login_still_works(self):
        r = requests.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD})
        assert r.status_code == 200
        assert "token" in r.json() and "user" in r.json()

    def test_decks_still_works(self, demo_token):
        r = requests.get(f"{API}/decks", headers=_H(demo_token))
        assert r.status_code == 200
        decks = r.json()["decks"]
        assert len(decks) >= 4
        slugs = {d["slug"] for d in decks}
        assert {"blooming", "romance", "passion", "kamasutra"}.issubset(slugs)
