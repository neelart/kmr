"""Articles: text/blog content for the Learning Hub.

Endpoints:
  GET  /api/articles                       -- list (public to logged-in users)
  GET  /api/articles/{id}                  -- detail
  POST /api/admin/articles                 -- admin create
  PATCH /api/admin/articles/{id}           -- admin update
  DELETE /api/admin/articles/{id}          -- admin delete
"""
from __future__ import annotations
import uuid
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from server import db, now_utc, sanitize, get_current_user, require_admin

router = APIRouter(prefix="/api")


class ArticleIn(BaseModel):
    title: str
    content: str  # markdown/text
    excerpt: Optional[str] = ""
    category: str = "relationship"
    cover_image_url: Optional[str] = ""
    tags: List[str] = []
    read_minutes: int = 5
    is_active: bool = True


class ArticleUpdateIn(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    excerpt: Optional[str] = None
    category: Optional[str] = None
    cover_image_url: Optional[str] = None
    tags: Optional[List[str]] = None
    read_minutes: Optional[int] = None
    is_active: Optional[bool] = None


@router.get("/articles")
async def list_articles(q: Optional[str] = None, category: Optional[str] = None, user: dict = Depends(get_current_user)):
    query: dict = {"is_active": True}
    if category and category != "all":
        query["category"] = category
    if q:
        # Case-insensitive text search over title, excerpt, content, tags
        query["$or"] = [
            {"title": {"$regex": q, "$options": "i"}},
            {"excerpt": {"$regex": q, "$options": "i"}},
            {"content": {"$regex": q, "$options": "i"}},
            {"tags": {"$regex": q, "$options": "i"}},
        ]
    items = []
    async for a in db.articles.find(query).sort("created_at", -1):
        items.append(sanitize(a))
    return {"articles": items}


@router.get("/articles/{article_id}")
async def get_article(article_id: str, user: dict = Depends(get_current_user)):
    a = await db.articles.find_one({"id": article_id, "is_active": True})
    if not a:
        raise HTTPException(status_code=404, detail="Article not found")
    return {"article": sanitize(a)}


@router.get("/admin/articles")
async def admin_list_articles(user: dict = Depends(require_admin)):
    items = []
    async for a in db.articles.find({}).sort("created_at", -1):
        items.append(sanitize(a))
    return {"articles": items}


@router.post("/admin/articles")
async def admin_create_article(body: ArticleIn, user: dict = Depends(require_admin)):
    doc = {"id": str(uuid.uuid4()), **body.dict(), "created_at": now_utc().isoformat()}
    await db.articles.insert_one(doc)
    return {"article": sanitize(doc)}


@router.patch("/admin/articles/{article_id}")
async def admin_update_article(article_id: str, body: ArticleUpdateIn, user: dict = Depends(require_admin)):
    update = {k: v for k, v in body.dict().items() if v is not None}
    if update:
        update["updated_at"] = now_utc().isoformat()
        await db.articles.update_one({"id": article_id}, {"$set": update})
    a = await db.articles.find_one({"id": article_id})
    if not a:
        raise HTTPException(status_code=404, detail="Article not found")
    return {"article": sanitize(a)}


@router.delete("/admin/articles/{article_id}")
async def admin_delete_article(article_id: str, user: dict = Depends(require_admin)):
    r = await db.articles.delete_one({"id": article_id})
    return {"ok": True, "deleted": r.deleted_count}
