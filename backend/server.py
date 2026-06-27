"""ARYA AI - FastAPI entrypoint"""
from fastapi import FastAPI
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from pathlib import Path
import os
import logging

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from routers.auth import router as auth_router
from routers.chat import router as chat_router
from routers.files import router as files_router
from routers.tools import router as tools_router
from routers.misc import router as misc_router

app = FastAPI(title="ARYA AI", version="2.0")

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(chat_router)
app.include_router(files_router)
app.include_router(tools_router)
app.include_router(misc_router)


@app.get("/api/")
async def root():
    return {"app": "ARYA AI", "version": "2.0", "status": "ok"}


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
