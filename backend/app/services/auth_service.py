from datetime import datetime, timedelta, timezone

import bcrypt
from bson import ObjectId
from fastapi import HTTPException, status
from jose import jwt

from backend.app.config import settings
from backend.app.database.connection import get_database
from backend.app.models.user import User


def _normalize_email(email: str) -> str:
    return email.strip().lower()


# Hash a password
def hash_password(password: str) -> str:
    password_bytes = password.encode("utf-8")
    salt = bcrypt.gensalt()

    hashed_password = bcrypt.hashpw(password_bytes, salt)

    return hashed_password.decode("utf-8")


# Verify a password against its stored hash
def verify_password(password: str, hashed_password: str) -> bool:
    try:
        password_bytes = password.encode("utf-8")
        hashed_bytes = hashed_password.encode("utf-8")
        return bcrypt.checkpw(password_bytes, hashed_bytes)
    except ValueError:
        return False


# Create a JWT access token
def create_access_token(user_id: str) -> str:
    expire_time = datetime.now(timezone.utc) + timedelta(
        minutes=settings.access_token_expire_minutes
    )

    payload = {
        "sub": user_id,
        "exp": expire_time,
    }

    return jwt.encode(
        payload,
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )


# Decode and validate a JWT access token
def decode_access_token(token: str) -> str:
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload.get("sub")

    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user_id


# Find a user by email
async def get_user_by_email(email: str):
    database = get_database()
    normalized_email = _normalize_email(email)
    user_data = await database["users"].find_one({"email": normalized_email})

    if user_data is None:
        return None

    user_data["_id"] = str(user_data["_id"])

    return User.model_validate(user_data)


# Register a new user
async def register_user(user_data):
    database = get_database()
    users_collection = database["users"]
    normalized_email = _normalize_email(user_data.email)

    existing_user = await users_collection.find_one(
        {"email": normalized_email}
    )

    if existing_user:
        raise ValueError("Email is already registered")

    hashed_password = hash_password(user_data.password)

    user = User(
        name=user_data.name.strip(),
        email=normalized_email,
        department=user_data.department.strip(),
        semester=user_data.semester.strip() if user_data.semester else None,
        enrollment_id=user_data.enrollment_id,
        hashed_password=hashed_password,
        is_active=True,
    )

    result = await users_collection.insert_one(
        user.model_dump(by_alias=True, exclude_none=True)
    )

    user.id = str(result.inserted_id)

    return user


# Update an existing user's profile
async def update_user_profile(user_id: str, update_data):
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    database = get_database()
    users_collection = database["users"]

    fields = update_data.model_dump(exclude_unset=True)
    if "email" in fields and fields["email"] is not None:
        normalized_email = _normalize_email(fields["email"])
        existing = await users_collection.find_one(
            {"email": normalized_email, "_id": {"$ne": ObjectId(user_id)}}
        )
        if existing:
            raise ValueError("Email is already in use")
        fields["email"] = normalized_email

    for text_field in ("name", "department", "semester"):
        if text_field in fields and isinstance(fields[text_field], str):
            fields[text_field] = fields[text_field].strip()

    if fields:
        await users_collection.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": fields},
        )

    user_data = await users_collection.find_one({"_id": ObjectId(user_id)})
    if user_data is None:
        return None
    user_data["_id"] = str(user_data["_id"])
    return User.model_validate(user_data)


# Change password for an authenticated user
async def change_user_password(
    user: User,
    current_password: str,
    new_password: str,
):
    if not verify_password(current_password, user.hashed_password):
        raise ValueError("Current password is incorrect")

    if not ObjectId.is_valid(user.id):
        raise ValueError("Invalid user ID")

    database = get_database()
    new_hash = hash_password(new_password)
    await database["users"].update_one(
        {"_id": ObjectId(user.id)},
        {"$set": {"hashed_password": new_hash}},
    )


# Authenticate an existing user
async def authenticate_user(email: str, password: str):
    user = await get_user_by_email(email)

    if user is None:
        return None

    if not user.is_active:
        return None

    if not verify_password(password, user.hashed_password):
        return None

    return user