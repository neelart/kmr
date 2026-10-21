"""Admin content & commerce routes.

Migrated out of server.py for maintainability. Covers:
  /admin/tasks     — Love task CRUD
  /admin/learning  — YouTube playlist CRUD
  /admin/products  — product CRUD
  /admin/orders    — order list + status update (pushes notification)

Shared models, helpers, and the ``_push_notification`` helper are imported
from ``server`` at module load time.
"""
from __future__ import annotations
import uuid
from fastapi import APIRouter, Depends

from server import (
    db, now_utc, sanitize,
    require_admin,
    LoveTaskIn, LearningPlaylistIn, ProductIn, OrderStatusIn,
    PRODUCT_CATEGORIES,
    _push_notification,
)

router = APIRouter(prefix="/api")


# -------- Admin: Love tasks --------
@router.get("/admin/tasks")
async def admin_tasks(user: dict = Depends(require_admin)):
    items = []
    async for t in db.love_tasks.find().sort("created_at", -1):
        items.append(sanitize(t))
    return {"tasks": items}


@router.post("/admin/tasks")
async def admin_create_task(body: LoveTaskIn, user: dict = Depends(require_admin)):
    doc = {
        "id": str(uuid.uuid4()),
        **body.dict(),
        "steps": [{"id": str(uuid.uuid4()), **(s if isinstance(s, dict) else s.dict())} for s in body.steps],
        "created_at": now_utc().isoformat(),
    }
    await db.love_tasks.insert_one(doc)
    return {"task": sanitize(doc)}


@router.patch("/admin/tasks/{task_id}")
async def admin_update_task(task_id: str, body: LoveTaskIn, user: dict = Depends(require_admin)):
    payload = body.dict()
    payload["steps"] = [{"id": str(uuid.uuid4()), **(s if isinstance(s, dict) else s.dict())} for s in body.steps]
    await db.love_tasks.update_one({"id": task_id}, {"$set": payload})
    t = await db.love_tasks.find_one({"id": task_id})
    return {"task": sanitize(t)}


@router.delete("/admin/tasks/{task_id}")
async def admin_delete_task(task_id: str, user: dict = Depends(require_admin)):
    await db.love_tasks.delete_one({"id": task_id})
    return {"ok": True}


# -------- Admin: Learning hub playlists --------
@router.get("/admin/learning")
async def admin_learning(user: dict = Depends(require_admin)):
    items = []
    async for p in db.learning_playlists.find().sort("category", 1):
        items.append(sanitize(p))
    return {"playlists": items}


@router.post("/admin/learning")
async def admin_create_learning(body: LearningPlaylistIn, user: dict = Depends(require_admin)):
    doc = {"id": str(uuid.uuid4()), **body.dict(), "created_at": now_utc().isoformat()}
    await db.learning_playlists.insert_one(doc)
    return {"playlist": sanitize(doc)}


@router.patch("/admin/learning/{playlist_id}")
async def admin_update_learning(playlist_id: str, body: LearningPlaylistIn, user: dict = Depends(require_admin)):
    await db.learning_playlists.update_one({"id": playlist_id}, {"$set": body.dict()})
    p = await db.learning_playlists.find_one({"id": playlist_id})
    return {"playlist": sanitize(p)}


@router.delete("/admin/learning/{playlist_id}")
async def admin_delete_learning(playlist_id: str, user: dict = Depends(require_admin)):
    await db.learning_playlists.delete_one({"id": playlist_id})
    return {"ok": True}


# -------- Admin: Products --------
@router.get("/admin/products")
async def admin_products_list(user: dict = Depends(require_admin)):
    items = []
    async for p in db.products.find().sort("category", 1):
        items.append(sanitize(p))
    return {"products": items, "categories": PRODUCT_CATEGORIES}


@router.post("/admin/products")
async def admin_products_create(body: ProductIn, user: dict = Depends(require_admin)):
    doc = {"id": str(uuid.uuid4()), **body.dict(), "created_at": now_utc().isoformat()}
    await db.products.insert_one(doc)
    return {"product": sanitize(doc)}


@router.patch("/admin/products/{product_id}")
async def admin_products_update(product_id: str, body: ProductIn, user: dict = Depends(require_admin)):
    await db.products.update_one({"id": product_id}, {"$set": body.dict()})
    p = await db.products.find_one({"id": product_id})
    return {"product": sanitize(p)}


@router.delete("/admin/products/{product_id}")
async def admin_products_delete(product_id: str, user: dict = Depends(require_admin)):
    await db.products.delete_one({"id": product_id})
    return {"ok": True}


# -------- Admin: Orders --------
@router.get("/admin/orders")
async def admin_orders_list(user: dict = Depends(require_admin)):
    items = []
    async for o in db.orders.find().sort("created_at", -1):
        u = await db.users.find_one({"id": o["user_id"]})
        items.append({**sanitize(o), "user_name": u["name"] if u else None, "user_email": u["email"] if u else None})
    return {"orders": items}


@router.patch("/admin/orders/{order_id}")
async def admin_orders_update(order_id: str, body: OrderStatusIn, user: dict = Depends(require_admin)):
    await db.orders.update_one({"id": order_id}, {"$set": {"status": body.status, "updated_at": now_utc().isoformat()}})
    o = await db.orders.find_one({"id": order_id})
    if o:
        await _push_notification(
            o["user_id"],
            f"Order {body.status}",
            f"Your order #{o['id'][:8].upper()} is now {body.status}.",
            kind="order",
            ref_id=o["id"],
        )
    return {"order": sanitize(o)}
