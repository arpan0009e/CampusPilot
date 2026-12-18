import logging

from motor.motor_asyncio import AsyncIOMotorClient
from backend.app.config import settings

logger = logging.getLogger(__name__)

# Create MongoDB client
client = AsyncIOMotorClient(settings.mongodb_url)

# Select the application database
database = client[settings.database_name]


def get_database():
    """Return the MongoDB database instance."""
    return database


async def ensure_indexes():
    """Create essential MongoDB indexes on application startup."""
    try:
        db = get_database()
        await db["users"].create_index("email", unique=True)
        await db["tasks"].create_index([("user_id", 1), ("due_date", 1)])
        await db["notes"].create_index([("user_id", 1), ("topic", 1)])
        await db["reminders"].create_index([("user_id", 1), ("reminder_time", 1)])
        await db["subjects"].create_index([("user_id", 1), ("code", 1)])
        await db["chat_sessions"].create_index([("user_id", 1), ("updated_at", -1)])
    except Exception as exc:
        logger.warning("Skipping MongoDB index creation on startup: %s", exc)


async def check_database_connection():
    """Check whether MongoDB is reachable."""
    try:
        await client.admin.command("ping")
        return True
    except Exception:
        return False


def close_database():
    """Close the MongoDB connection."""
    client.close()