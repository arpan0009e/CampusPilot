from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import settings
from backend.app.database.connection import (
    check_database_connection,
    close_database,
    ensure_indexes,
)
from backend.app.routers.auth import router as auth_router
from backend.app.routers.tasks import router as tasks_router
from backend.app.routers.notes import router as notes_router
from backend.app.routers.reminders import router as reminders_router
from backend.app.routers.subjects import router as subjects_router
from backend.app.routers.chat import router as chat_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await ensure_indexes()
    yield
    close_database()


app = FastAPI(
    title=settings.app_name,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(tasks_router)
app.include_router(notes_router)
app.include_router(reminders_router)
app.include_router(subjects_router)
app.include_router(chat_router)


@app.get("/health", tags=["Health"])
async def health_check():
    db_connected = await check_database_connection()
    return {
        "status": "ok" if db_connected else "degraded",
        "database": "connected" if db_connected else "unreachable",
    }