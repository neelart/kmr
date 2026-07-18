"""Extras: store enhancements (featured products, categories, coupon-aware orders).

Endpoints:
  GET  /api/store/featured                 -- featured products for home carousel
  GET  /api/store/categories               -- structured category metadata
  POST /api/orders/preview                 -- price preview with optional coupon
  PATCH /api/admin/products/{id}/featured -- toggle featured flag
"""
from __future__ import annotations
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from server import db, now_utc, sanitize, get_current_user, require_admin, PRODUCT_CATEGORIES, OrderItemIn
from .coupons import find_and_validate_coupon, _compute_discount

router = APIRouter(prefix="/api")


@router.get("/store/featured")
async def list_featured(user: dict = Depends(get_current_user)):
    items = []
    async for p in db.products.find({"is_active": True, "is_featured": True}).sort("updated_at", -1).limit(12):
        items.append(sanitize(p))
    return {"products": items}


CATEGORY_META = {
    "decks": {"label": "Decks", "icon": "albums", "color": "#7B1E3A", "description": "Physical + digital couple decks"},
    "gifts": {"label": "Gifts", "icon": "gift", "color": "#D4AF37", "description": "Curated keepsakes for milestones"},
    "wellness": {"label": "Wellness", "icon": "leaf", "color": "#5A7D5A", "description": "Rituals, candles, and self-care"},
}


@router.get("/store/categories")
async def list_categories(user: dict = Depends(get_current_user)):
    cats = []
    for slug in PRODUCT_CATEGORIES:
        count = await db.products.count_documents({"is_active": True, "category": slug})
        meta = CATEGORY_META.get(slug, {"label": slug.title(), "icon": "pricetag", "color": "#7B1E3A", "description": ""})
        cats.append({"slug": slug, **meta, "count": count})
    return {"categories": cats}


class OrderPreviewIn(BaseModel):
    items: List[OrderItemIn]
    coupon_code: Optional[str] = None


@router.post("/orders/preview")
async def preview_order(body: OrderPreviewIn, user: dict = Depends(get_current_user)):
    if not body.items:
        raise HTTPException(status_code=400, detail="Cart is empty")
    subtotal = 0.0
    lines = []
    out_of_stock: List[str] = []
    for it in body.items:
        p = await db.products.find_one({"id": it.product_id, "is_active": True})
        if not p:
            raise HTTPException(status_code=400, detail=f"Product unavailable: {it.product_id}")
        qty = max(1, min(int(it.quantity), 10))
        stock = int(p.get("stock", 100))
        if stock <= 0:
            out_of_stock.append(p["name"])
        line_total = float(p["price_inr"]) * qty
        subtotal += line_total
        lines.append({"product_id": p["id"], "name": p["name"], "qty": qty, "line_total": line_total, "stock": stock})
    discount = 0.0
    coupon_info = None
    if body.coupon_code:
        c = await find_and_validate_coupon(body.coupon_code, subtotal)
        discount = _compute_discount(c, subtotal)
        coupon_info = {"code": c["code"], "discount_type": c["discount_type"], "discount_value": c["discount_value"]}
    total = round(subtotal - discount, 2)
    return {
        "subtotal": round(subtotal, 2),
        "discount_inr": round(discount, 2),
        "total": total,
        "coupon": coupon_info,
        "lines": lines,
        "out_of_stock": out_of_stock,
    }


class FeaturedIn(BaseModel):
    is_featured: bool


@router.patch("/admin/products/{product_id}/featured")
async def admin_toggle_featured(product_id: str, body: FeaturedIn, user: dict = Depends(require_admin)):
    r = await db.products.update_one({"id": product_id}, {"$set": {"is_featured": body.is_featured, "updated_at": now_utc().isoformat()}})
    if r.matched_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"ok": True}
