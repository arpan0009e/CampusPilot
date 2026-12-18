from fastapi import APIRouter, Depends, HTTPException, status

from backend.app.models.user import User
from backend.app.schemas.user import (
    PasswordChangeRequest,
    UserCreate,
    UserLogin,
    UserResponse,
    UserUpdate,
)
from backend.app.services.auth_dependency import get_current_user
from backend.app.services.auth_service import (
    authenticate_user,
    change_user_password,
    create_access_token,
    register_user,
    update_user_profile,
)
from backend.app.services.rate_limiter import rate_limit_auth


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"],
)


def _to_user_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        name=user.name,
        email=user.email,
        department=user.department,
        semester=user.semester,
        enrollment_id=user.enrollment_id,
        avatar=user.avatar,
        is_active=user.is_active,
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_auth)],
)
async def register(user_data: UserCreate):
    try:
        user = await register_user(user_data)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    return _to_user_response(user)


@router.post("/login", dependencies=[Depends(rate_limit_auth)])
async def login(user_data: UserLogin):
    user = await authenticate_user(
        user_data.email,
        user_data.password,
    )

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(user.id)

    return {
        "access_token": access_token,
        "token_type": "bearer",
    }


@router.get("/me", response_model=UserResponse)
async def get_me(
    current_user: User = Depends(get_current_user),
):
    return _to_user_response(current_user)


@router.put("/profile", response_model=UserResponse)
async def update_profile(
    profile_data: UserUpdate,
    current_user: User = Depends(get_current_user),
):
    try:
        updated_user = await update_user_profile(current_user.id, profile_data)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    if updated_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    return _to_user_response(updated_user)


@router.put("/change-password")
async def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
):
    try:
        await change_user_password(
            current_user,
            payload.current_password,
            payload.new_password,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    return {"success": True, "message": "Password updated successfully"}