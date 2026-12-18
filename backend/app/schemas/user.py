from pydantic import BaseModel, EmailStr, Field


class UserCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=72)
    department: str = Field(..., min_length=1, max_length=120)
    semester: str | None = Field(default=None, max_length=40)
    enrollment_id: int | None = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    email: EmailStr | None = None
    department: str | None = Field(default=None, min_length=1, max_length=120)
    semester: str | None = Field(default=None, max_length=40)
    enrollment_id: int | None = None
    avatar: str | None = None


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=6, max_length=72)


class UserResponse(BaseModel):
    id: str
    name: str
    email: EmailStr
    department: str
    semester: str | None = None
    enrollment_id: int | None = None
    avatar: str | None = None
    is_active: bool