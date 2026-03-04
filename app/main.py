from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router as api_router
from app.core.logging_setup import setup_logging

APP_DIR = Path(__file__).resolve().parent
STATIC_DIR = APP_DIR / "static"

setup_logging()

app = FastAPI(title="Telegram Mini App Roulette")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/miniapp")
async def miniapp() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")
