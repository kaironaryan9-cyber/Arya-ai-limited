"""ARYA AI - Tools: weather, time, calculator, web search, image generation, voice STT"""
import os
import ast
import math
import base64
import operator as op
from datetime import datetime
from typing import Optional, List
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, Request, Header, HTTPException, UploadFile, File
from pydantic import BaseModel
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent

from routers.auth import get_current_user

router = APIRouter(prefix="/api/tools", tags=["tools"])
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")


# ---------- TIME ----------
@router.get("/time")
async def get_time(tz: str = "Asia/Kolkata"):
    try:
        now = datetime.now(ZoneInfo(tz))
    except Exception:
        now = datetime.now(ZoneInfo("UTC"))
        tz = "UTC"
    return {
        "iso": now.isoformat(),
        "date": now.strftime("%A, %d %B %Y"),
        "time": now.strftime("%I:%M:%S %p"),
        "timezone": tz,
    }


# ---------- WEATHER (Open-Meteo, no key required) ----------
@router.get("/weather")
async def weather(city: str = "Mumbai"):
    async with httpx.AsyncClient(timeout=15) as http:
        g = await http.get("https://geocoding-api.open-meteo.com/v1/search", params={"name": city, "count": 1})
        gd = g.json().get("results") or []
        if not gd:
            raise HTTPException(404, f"City not found: {city}")
        lat, lon, label = gd[0]["latitude"], gd[0]["longitude"], gd[0]["name"]
        w = await http.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat, "longitude": lon,
                "current": "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
                "timezone": "auto",
            },
        )
    data = w.json().get("current", {})
    return {
        "city": label,
        "temperature_c": data.get("temperature_2m"),
        "feels_like_c": data.get("apparent_temperature"),
        "humidity": data.get("relative_humidity_2m"),
        "wind_kph": data.get("wind_speed_10m"),
        "weather_code": data.get("weather_code"),
    }


# ---------- CALCULATOR (safe AST eval) ----------
_OPS = {
    ast.Add: op.add, ast.Sub: op.sub, ast.Mult: op.mul, ast.Div: op.truediv,
    ast.Pow: op.pow, ast.Mod: op.mod, ast.USub: op.neg, ast.UAdd: op.pos,
    ast.FloorDiv: op.floordiv,
}
_FUNCS = {n: getattr(math, n) for n in ("sqrt", "sin", "cos", "tan", "log", "log10", "exp", "ceil", "floor", "fabs")}
_FUNCS["abs"] = abs


def _safe_eval(node):
    if isinstance(node, ast.Num):
        return node.n
    if isinstance(node, ast.Constant):
        if isinstance(node.value, (int, float)):
            return node.value
        raise ValueError("Invalid constant")
    if isinstance(node, ast.BinOp):
        return _OPS[type(node.op)](_safe_eval(node.left), _safe_eval(node.right))
    if isinstance(node, ast.UnaryOp):
        return _OPS[type(node.op)](_safe_eval(node.operand))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in _FUNCS:
        return _FUNCS[node.func.id](*[_safe_eval(a) for a in node.args])
    if isinstance(node, ast.Name) and node.id in ("pi", "e"):
        return getattr(math, node.id)
    raise ValueError("Unsupported expression")


class CalcReq(BaseModel):
    expression: str


@router.post("/calculate")
async def calculate(req: CalcReq):
    try:
        tree = ast.parse(req.expression, mode="eval")
        result = _safe_eval(tree.body)
        return {"expression": req.expression, "result": result}
    except Exception as e:
        raise HTTPException(400, f"Invalid expression: {e}")


# ---------- WEB SEARCH (DuckDuckGo Instant Answer + HTML scrape) ----------
class SearchReq(BaseModel):
    query: str


@router.post("/search")
async def web_search(req: SearchReq):
    async with httpx.AsyncClient(timeout=15, headers={"User-Agent": "Mozilla/5.0 ARYA-AI"}) as http:
        # DuckDuckGo Instant Answer
        r = await http.get("https://api.duckduckgo.com/", params={"q": req.query, "format": "json", "no_html": 1})
        try:
            j = r.json()
        except Exception:
            j = {}
        results = []
        if j.get("AbstractText"):
            results.append({"title": j.get("Heading") or req.query, "snippet": j["AbstractText"], "url": j.get("AbstractURL", "")})
        for rel in (j.get("RelatedTopics") or [])[:8]:
            if isinstance(rel, dict) and rel.get("Text"):
                results.append({"title": rel.get("Text", "")[:80], "snippet": rel.get("Text", ""), "url": rel.get("FirstURL", "")})
    return {"query": req.query, "results": results[:8]}


# ---------- IMAGE GENERATION (Gemini Nano Banana via Universal Key) ----------
class ImageGenReq(BaseModel):
    prompt: str


@router.post("/image/generate")
async def image_generate(req: ImageGenReq, request: Request, authorization: Optional[str] = Header(None)):
    await get_current_user(request, authorization)
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        # Use Gemini image generation
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id="img_gen",
            system_message="You generate images from descriptions.",
        ).with_model("gemini", "gemini-2.5-flash-image-preview")
        msg = UserMessage(text=req.prompt)
        response = await chat.send_message(msg)
        # response is expected to contain image data
        images = []
        if hasattr(response, 'images') and response.images:
            for img in response.images:
                if hasattr(img, 'data'):
                    images.append("data:image/png;base64," + base64.b64encode(img.data).decode())
        # Fallback: try response.content as text + image
        if not images and isinstance(response, str):
            return {"prompt": req.prompt, "images": [], "text": response}
        return {"prompt": req.prompt, "images": images}
    except Exception as e:
        raise HTTPException(500, f"Image generation failed: {e}")


# ---------- VOICE STT (Whisper via Universal Key) ----------
@router.post("/voice/transcribe")
async def transcribe(
    request: Request,
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(None),
):
    await get_current_user(request, authorization)
    try:
        from emergentintegrations.llm.openai.stt import OpenAISTT
        audio_bytes = await file.read()
        stt = OpenAISTT(api_key=EMERGENT_LLM_KEY, model="whisper-1")
        text = await stt.transcribe(audio_bytes, filename=file.filename or "audio.webm")
        return {"text": text}
    except Exception as e:
        # Graceful fallback - browser uses Web Speech API
        raise HTTPException(500, f"STT failed: {e}")
