"""ARYA AI - Chat (streaming) + conversation management"""
import os
import json
import httpx
from typing import Optional, List
from fastapi import APIRouter, Request, HTTPException, Header
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone

from db import db, utcnow, new_id
from routers.auth import get_current_user
from services.personalities import PERSONALITIES, MODELS

router = APIRouter(prefix="/api", tags=["chat"])

EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")
OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "")


def _model_to_provider(model_id: str):
    for m in MODELS:
        if m["id"] == model_id:
            return m["provider"], m["id"]
    return "anthropic", "claude-sonnet-4-6"


class ChatRequest(BaseModel):
    conversation_id: Optional[str] = None
    message: str
    model: str = "claude-sonnet-4-6"
    personality: str = "arya"
    attachments: Optional[List[dict]] = None  # [{type, name, content_text}]


@router.get("/models")
async def list_models():
    return {"models": MODELS, "personalities": PERSONALITIES}


@router.get("/conversations")
async def list_conversations(request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    convs = await db.conversations.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).sort("updated_at", -1).to_list(200)
    return convs


@router.post("/conversations")
async def create_conversation(request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    conv = {
        "conversation_id": new_id("conv_"),
        "user_id": user["user_id"],
        "title": "New chat",
        "model": "claude-sonnet-4-6",
        "personality": "arya",
        "created_at": utcnow().isoformat(),
        "updated_at": utcnow().isoformat(),
    }
    await db.conversations.insert_one(dict(conv))
    return conv


@router.get("/conversations/{cid}/messages")
async def get_messages(cid: str, request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    conv = await db.conversations.find_one({"conversation_id": cid, "user_id": user["user_id"]}, {"_id": 0})
    if not conv:
        raise HTTPException(404, "Conversation not found")
    msgs = await db.messages.find({"conversation_id": cid}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    return {"conversation": conv, "messages": msgs}


@router.delete("/conversations/{cid}")
async def delete_conversation(cid: str, request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    await db.conversations.delete_one({"conversation_id": cid, "user_id": user["user_id"]})
    await db.messages.delete_many({"conversation_id": cid})
    return {"ok": True}


async def _stream_ollama(message: str, system: str, history: list):
    """Stream from a user-provided Ollama URL (optional)."""
    if not OLLAMA_BASE_URL:
        yield "Ollama is not configured. Set OLLAMA_BASE_URL in backend .env."
        return
    payload = {
        "model": "llama3",
        "messages": [{"role": "system", "content": system}] +
                    [{"role": m["role"], "content": m["content"]} for m in history] +
                    [{"role": "user", "content": message}],
        "stream": True,
    }
    try:
        async with httpx.AsyncClient(timeout=120) as http:
            async with http.stream("POST", f"{OLLAMA_BASE_URL.rstrip('/')}/api/chat", json=payload) as r:
                async for line in r.aiter_lines():
                    if not line.strip():
                        continue
                    try:
                        obj = json.loads(line)
                        chunk = obj.get("message", {}).get("content", "")
                        if chunk:
                            yield chunk
                    except Exception:
                        continue
    except Exception as e:
        yield f"\n[Ollama error: {e}]"


@router.post("/chat/stream")
async def chat_stream(payload: ChatRequest, request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)

    # Ensure conversation exists
    conv_id = payload.conversation_id
    if conv_id:
        conv = await db.conversations.find_one({"conversation_id": conv_id, "user_id": user["user_id"]}, {"_id": 0})
        if not conv:
            raise HTTPException(404, "Conversation not found")
    else:
        conv = {
            "conversation_id": new_id("conv_"),
            "user_id": user["user_id"],
            "title": payload.message[:60] or "New chat",
            "model": payload.model,
            "personality": payload.personality,
            "created_at": utcnow().isoformat(),
            "updated_at": utcnow().isoformat(),
        }
        await db.conversations.insert_one(dict(conv))
        conv_id = conv["conversation_id"]

    # Long-term memory (notes) injection
    mem_docs = await db.memories.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(20)
    memory_block = ""
    if mem_docs:
        memory_block = "\n\nRemembered facts about the user:\n" + "\n".join(f"- {m['content']}" for m in mem_docs)

    persona = PERSONALITIES.get(payload.personality, PERSONALITIES["arya"])
    system_prompt = persona["prompt"] + memory_block
    if user.get("name") and not user.get("is_guest"):
        system_prompt += f"\nUser's name: {user['name']}."

    # Build user message with attachments context
    user_text = payload.message
    if payload.attachments:
        attach_text = "\n\n".join(
            f"[Attached file: {a.get('name','file')}]\n{a.get('content_text','')[:6000]}"
            for a in payload.attachments
        )
        user_text = f"{user_text}\n\n{attach_text}"

    # Save user message
    user_msg_id = new_id("msg_")
    await db.messages.insert_one({
        "message_id": user_msg_id,
        "conversation_id": conv_id,
        "user_id": user["user_id"],
        "role": "user",
        "content": payload.message,
        "attachments": payload.attachments or [],
        "model": payload.model,
        "created_at": utcnow().isoformat(),
    })

    # Pull last history for context (last 20)
    history_docs = await db.messages.find(
        {"conversation_id": conv_id}, {"_id": 0}
    ).sort("created_at", 1).to_list(40)
    history = [{"role": h["role"], "content": h["content"]} for h in history_docs[:-1]]

    provider, model_name = _model_to_provider(payload.model)

    async def event_stream():
        full = ""
        try:
            if provider == "ollama":
                async for chunk in _stream_ollama(user_text, system_prompt, history):
                    full += chunk
                    yield f"data: {json.dumps({'delta': chunk})}\n\n"
            else:
                chat = LlmChat(
                    api_key=EMERGENT_LLM_KEY,
                    session_id=conv_id,
                    system_message=system_prompt,
                ).with_model(provider, model_name)

                # Replay history into the chat session (LlmChat is per-session)
                # We re-inject prior turns by including them in the user message context block.
                # Simpler: prepend as a brief context summary.
                context_block = ""
                if history:
                    context_block = "Previous conversation:\n" + "\n".join(
                        f"{h['role'].upper()}: {h['content'][:1500]}" for h in history[-8:]
                    ) + "\n\nNow respond to:\n"
                msg = UserMessage(text=context_block + user_text)
                async for ev in chat.stream_message(msg):
                    if isinstance(ev, TextDelta):
                        full += ev.content
                        yield f"data: {json.dumps({'delta': ev.content})}\n\n"
                    elif isinstance(ev, StreamDone):
                        break
        except Exception as e:
            err = f"\n\n_Error: {str(e)}_"
            full += err
            yield f"data: {json.dumps({'delta': err})}\n\n"

        # Save assistant message
        await db.messages.insert_one({
            "message_id": new_id("msg_"),
            "conversation_id": conv_id,
            "user_id": user["user_id"],
            "role": "assistant",
            "content": full,
            "model": payload.model,
            "created_at": utcnow().isoformat(),
        })
        # Auto-title for new chats
        if conv.get("title") in (None, "", "New chat"):
            new_title = (payload.message[:48] + "…") if len(payload.message) > 48 else payload.message
            await db.conversations.update_one(
                {"conversation_id": conv_id},
                {"$set": {"title": new_title, "updated_at": utcnow().isoformat()}},
            )
        else:
            await db.conversations.update_one(
                {"conversation_id": conv_id},
                {"$set": {"updated_at": utcnow().isoformat()}},
            )

        yield f"data: {json.dumps({'done': True, 'conversation_id': conv_id})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )
