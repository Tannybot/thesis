"""Auth schemas — login, register, and token responses."""
from pydantic import BaseModel, EmailStr, Field, model_validator


class LoginRequest(BaseModel, extra="forbid"):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=1024)


class BrowserLogin(LoginRequest):
    remember: bool = False


class RefreshRequest(BaseModel, extra="forbid"):
    refresh_token: str = Field(max_length=4096)


class PasswordResetRequest(BaseModel, extra="forbid"):
    email: EmailStr


class PasswordResetConfirm(BaseModel, extra="forbid"):
    token: str = Field(..., min_length=32, max_length=128)
    password: str = Field(..., min_length=12, max_length=256)
    confirm_password: str = Field(..., min_length=12, max_length=256)

    @model_validator(mode="after")
    def validate_passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Confirm password must match password")
        return self


class RegisterRequest(BaseModel, extra="forbid"):
    full_name: str = Field(..., min_length=2, max_length=255)
    email: EmailStr
    password: str = Field(..., min_length=12, max_length=256)
    confirm_password: str = Field(..., min_length=12, max_length=256)

    @model_validator(mode="after")
    def validate_passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Confirm password must match password")
        return self


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    user_id: int | None = None
    email: str | None = None
    role: str | None = None
