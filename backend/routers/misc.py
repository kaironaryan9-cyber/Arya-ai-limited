"""ARYA AI - Long-term memory, conversation export, admin/analytics"""
import io
from typing import Optional
from fastapi import APIRouter, Request, Header, HTTPException
from fastapi.responses import StreamingResponse, PlainTextResponse
from pydantic import BaseModel
from reportlab.lib.pagesizes import LETTER
from reportlab.pdfgen import canvas
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.units import inch

from db import db, utcnow, new_id
from routers.auth import get_current_user

router = APIRouter(prefix="/api", tags=["misc"])


# ---------- MEMORY ----------
class MemoryReq(BaseModel):
    content: str


@router.get("/memory")
async def list_memory(request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    items = await db.memories.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return items


@router.post("/memory")
async def add_memory(req: MemoryReq, request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    doc = {
        "memory_id": new_id("mem_"),
        "user_id": user["user_id"],
        "content": req.content.strip(),
        "created_at": utcnow().isoformat(),
    }
    await db.memories.insert_one(dict(doc))
    return doc


@router.delete("/memory/{mid}")
async def del_memory(mid: str, request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    await db.memories.delete_one({"memory_id": mid, "user_id": user["user_id"]})
    return {"ok": True}


# ---------- EXPORT ----------
@router.get("/export/{cid}.txt")
async def export_txt(cid: str, request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    conv = await db.conversations.find_one({"conversation_id": cid, "user_id": user["user_id"]}, {"_id": 0})
    if not conv:
        raise HTTPException(404)
    msgs = await db.messages.find({"conversation_id": cid}, {"_id": 0}).sort("created_at", 1).to_list(2000)
    lines = [f"ARYA AI Conversation: {conv['title']}", "=" * 60, ""]
    for m in msgs:
        lines.append(f"[{m['role'].upper()}] ({m.get('created_at','')})")
        lines.append(m["content"])
        lines.append("")
    return PlainTextResponse("\n".join(lines))


@router.get("/export/{cid}.pdf")
async def export_pdf(cid: str, request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    conv = await db.conversations.find_one({"conversation_id": cid, "user_id": user["user_id"]}, {"_id": 0})
    if not conv:
        raise HTTPException(404)
    msgs = await db.messages.find({"conversation_id": cid}, {"_id": 0}).sort("created_at", 1).to_list(2000)

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=LETTER, topMargin=0.6 * inch)
    styles = getSampleStyleSheet()
    story = [Paragraph(f"<b>ARYA AI — {conv['title']}</b>", styles["Title"]), Spacer(1, 12)]
    for m in msgs:
        role = "User" if m["role"] == "user" else "ARYA"
        story.append(Paragraph(f"<b>{role}</b>", styles["Heading4"]))
        safe = (m["content"] or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br/>")
        story.append(Paragraph(safe, styles["BodyText"]))
        story.append(Spacer(1, 10))
    doc.build(story)
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf",
                             headers={"Content-Disposition": f'attachment; filename="arya-{cid}.pdf"'})


# ---------- USER PREFERENCES ----------
class PrefsReq(BaseModel):
    preferences: dict


@router.post("/me/preferences")
async def save_prefs(req: PrefsReq, request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"preferences": req.preferences}})
    return {"ok": True}


# ---------- ADMIN / ANALYTICS ----------
async def _require_admin(request, authorization):
    user = await get_current_user(request, authorization)
    if not user.get("is_admin"):
        raise HTTPException(403, "Admin only")
    return user


@router.get("/admin/stats")
async def admin_stats(request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    # Anyone can see their own stats; admin sees all.
    is_admin = user.get("is_admin")
    user_filter = {} if is_admin else {"user_id": user["user_id"]}
    total_users = await db.users.count_documents({}) if is_admin else 1
    total_convs = await db.conversations.count_documents(user_filter)
    total_msgs = await db.messages.count_documents(user_filter)
    # Model usage
    pipeline = [
        {"$match": user_filter},
        {"$group": {"_id": "$model", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
    ]
    model_usage = await db.messages.aggregate(pipeline).to_list(20)
    return {
        "is_admin": is_admin,
        "total_users": total_users,
        "total_conversations": total_convs,
        "total_messages": total_msgs,
        "model_usage": [{"model": m["_id"] or "unknown", "count": m["count"]} for m in model_usage],
    }
