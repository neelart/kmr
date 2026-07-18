"""Coupons: promotional codes usable at checkout.

Discount types:
  - percent: X% off (max 100)
  - flat:    flat INR discount

Endpoints:
  POST   /api/coupons/validate            -- validate code + return discount preview
  GET    /api/admin/coupons               -- admin list
  POST   /api/admin/coupons               -- admin create
  PATCH  /api/admin/coupons/{id}          -- admin update
  DELETE /api/admin/coupons/{id}          -- admin delete
"""
from __future__ import annotations
import uuid
from typing import Optional, Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from server import db, now_utc, sanitize, get_current_user, require_admin

router = APIRouter(prefix="/api")


class CouponIn(BaseModel):
    code: str
    discount_type: Literal["percent", "flat"] = "percent"
    discount_value: float = 10.0  # percent (0-100) or INR amount
    min_order_inr: float = 0.0
    max_discount_inr: Optional[float] = None  # cap for percent
    is_active: bool = True
    usage_limit: Optional[int] = None  # None = unlimited
    used_count: int = 0
    expires_at: Optional[str] = None  # ISO datetime
    note: Optional[str] = ""


class CouponUpdateIn(BaseModel):
    code: Optional[str] = None
    discount_type: Optional[Literal["percent", "flat"]] = None
    discount_value: Optional[float] = None
    min_order_inr: Optional[float] = None
    max_discount_inr: Optional[float] = None
    is_active: Optional[bool] = None
    usage_limit: Optional[int] = None
    expires_at: Optional[str] = None
    note: Optional[str] = None


class ValidateCouponIn(BaseModel):
    code: str
    subtotal_inr: float


def _compute_discount(coupon: dict, subtotal: float) -> float:
    if subtotal < float(coupon.get("min_order_inr", 0) or 0):
        raise HTTPException(status_code=400, detail="Order below minimum for this coupon")
    if coupon.get("discount_type") == "flat":
        d = float(coupon.get("discount_value", 0))
    else:
        pct = float(coupon.get("discount_value", 0))
        d = subtotal * (pct / 100.0)
        cap = coupon.get("max_discount_inr")
        if cap is not None:
            d = min(d, float(cap))
    return round(min(d, subtotal), 2)


async def find_and_validate_coupon(code: str, subtotal: float) -> dict:
    if not code:
        raise HTTPException(status_code=400, detail="Coupon code required")
    c = await db.coupons.find_one({"code": code.strip().upper()})
    if not c:
        raise HTTPException(status_code=404, detail="Invalid coupon code")
    if not c.get("is_active", True):
        raise HTTPException(status_code=400, detail="This coupon is no longer active")
    exp = c.get("expires_at")
    if exp:
        try:
            from datetime import datetime, timezone
            if datetime.fromisoformat(exp.replace("Z", "+00:00")) < datetime.now(timezone.utc):
                raise HTTPException(status_code=400, detail="Coupon has expired")
        except HTTPException:
            raise
        except Exception:
            pass  # ignore malformed dates
    limit = c.get("usage_limit")
    if limit is not None and int(c.get("used_count", 0)) >= int(limit):
        raise HTTPException(status_code=400, detail="Coupon usage limit reached")
    _compute_discount(c, subtotal)  # raises if below min
    return c


@router.post("/coupons/validate")
async def validate_coupon(body: ValidateCouponIn, user: dict = Depends(get_current_user)):
    c = await find_and_validate_coupon(body.code, body.subtotal_inr)
    discount = _compute_discount(c, body.subtotal_inr)
    return {
        "ok": True,
        "code": c["code"],
        "discount_type": c["discount_type"],
        "discount_value": c["discount_value"],
        "discount_inr": discount,
        "total_after": round(body.subtotal_inr - discount, 2),
    }


@router.get("/admin/coupons")
async def admin_list_coupons(user: dict = Depends(require_admin)):
    items = []
    async for c in db.coupons.find({}).sort("created_at", -1):
        items.append(sanitize(c))
    return {"coupons": items}


@router.post("/admin/coupons")
async def admin_create_coupon(body: CouponIn, user: dict = Depends(require_admin)):
    body_dict = body.dict()
    body_dict["code"] = body_dict["code"].strip().upper()
    if await db.coupons.find_one({"code": body_dict["code"]}):
        raise HTTPException(status_code=409, detail="Coupon code already exists")
    doc = {"id": str(uuid.uuid4()), **body_dict, "created_at": now_utc().isoformat()}
    await db.coupons.insert_one(doc)
    return {"coupon": sanitize(doc)}


@router.patch("/admin/coupons/{coupon_id}")
async def admin_update_coupon(coupon_id: str, body: CouponUpdateIn, user: dict = Depends(require_admin)):
    update = {k: v for k, v in body.dict().items() if v is not None}
    if "code" in update:
        update["code"] = update["code"].strip().upper()
    if update:
        update["updated_at"] = now_utc().isoformat()
        await db.coupons.update_one({"id": coupon_id}, {"$set": update})
    c = await db.coupons.find_one({"id": coupon_id})
    if not c:
        raise HTTPException(status_code=404, detail="Coupon not found")
    return {"coupon": sanitize(c)}


@router.delete("/admin/coupons/{coupon_id}")
async def admin_delete_coupon(coupon_id: str, user: dict = Depends(require_admin)):
    r = await db.coupons.delete_one({"id": coupon_id})
    return {"ok": True, "deleted": r.deleted_count}
