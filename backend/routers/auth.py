"""ARYA AI - Authentication helpers (Emergent Google + Guest)"""
import os
import httpx
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Request, HTTPException, Response, Header
from pydantic import BaseModel
from typing import Optional
from db import db, utcnow, new_id

router = APIRouter(prefix="/api/auth", tags=["auth"])

EMERGENT_AUTH_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"


class SessionExchange(BaseModel):
    session_id: str


async def _get_user_by_token(token: str):
    """Look up user by session_token. Returns user dict or None."""
    if not token:
        return None
    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not sess:
        return None
    exp = sess.get("expires_at")
    if isinstance(exp, str):
        exp = datetime.fromisoformat(exp)
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp and exp < utcnow():
        return None
    user = await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0})
    return user


async def get_current_user(request: Request, authorization: Optional[str] = Header(None)):
    """Returns user dict from cookie or bearer header."""
    token = request.cookies.get("session_token")
    if not token and authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    user = await _get_user_by_token(token) if token else None
    if not user:
        raise HTTPException(401, "Not authenticated")
    return user


async def get_current_user_optional(request: Request, authorization: Optional[str] = Header(None)):
    """Same but returns None if not authenticated (no 401)."""
    token = request.cookies.get("session_token")
    if not token and authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    if not token:
        return None
    return await _get_user_by_token(token)


# REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
@router.post("/session")
async def exchange_session(payload: SessionExchange, response: Response):
    """Exchange Emergent session_id (from URL fragment) for a session_token cookie."""
    async with httpx.AsyncClient(timeout=15) as http:
        r = await http.get(EMERGENT_AUTH_URL, headers={"X-Session-ID": payload.session_id})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid session")
    data = r.json()
    email = data["email"]

    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        user_id = new_id("user_")
        user = {
            "user_id": user_id,
            "email": email,
            "name": data.get("name", email.split("@")[0]),
            "picture": data.get("picture", ""),
            "is_guest": False,
            "is_admin": False,
            "created_at": utcnow().isoformat(),
            "preferences": {},
        }
        await db.users.insert_one(dict(user))
    else:
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": {"name": data.get("name", user["name"]), "picture": data.get("picture", user.get("picture", ""))}}
        )

    session_token = data["session_token"]
    expires_at = utcnow() + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user["user_id"],
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": utcnow().isoformat(),
    })
    response.set_cookie(
        key="session_token", value=session_token,
        httponly=True, secure=True, samesite="none",
        max_age=7 * 24 * 3600, path="/",
    )
    return {"user": user, "session_token": session_token}


@router.post("/guest")
async def guest_login(response: Response):
    """Create a guest user (no email, no persistence beyond 7 days)."""
    user_id = new_id("guest_")
    user = {
        "user_id": user_id,
        "email": f"{user_id}@guest.arya.ai",
        "name": "Guest",
        "picture": "",
        "is_guest": True,
        "is_admin": False,
        "created_at": utcnow().isoformat(),
        "preferences": {},
    }
    await db.users.insert_one(dict(user))
    session_token = new_id("gtok_") + new_id("")
    expires_at = utcnow() + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": utcnow().isoformat(),
    })
    response.set_cookie(
        key="session_token", value=session_token,
        httponly=True, secure=True, samesite="none",
        max_age=7 * 24 * 3600, path="/",
    )
    return {"user": user, "session_token": session_token}


@router.get("/me")
async def me(request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    return user


@router.post("/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}
