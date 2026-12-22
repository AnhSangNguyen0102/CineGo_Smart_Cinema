import re
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    email: EmailStr
    phone: str | None
    role: str
    status: str
    created_at: datetime


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=32)
    password: str = Field(min_length=8, max_length=128)
    password_confirmation: str = Field(min_length=8, max_length=128)

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Full name cannot be blank")
        return value

    @model_validator(mode="after")
    def passwords_match(self) -> "RegisterRequest":
        if self.password != self.password_confirmation:
            raise ValueError("Passwords do not match")
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: UserPublic


_PHONE_PATTERN = re.compile(r"^\+?[\d\s\-().]{8,20}$")


def _validate_optional_phone(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    digits = re.sub(r"\D", "", cleaned)
    if not _PHONE_PATTERN.match(cleaned) or not (8 <= len(digits) <= 15):
        raise ValueError("Invalid phone number format")
    return cleaned


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    phone: str | None = Field(default=None, max_length=32)
    current_password: str | None = Field(default=None, min_length=1, max_length=128)
    new_password: str | None = Field(default=None, min_length=8, max_length=128)
    new_password_confirmation: str | None = Field(default=None, min_length=8, max_length=128)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return _validate_optional_phone(value)

    @field_validator("full_name")
    @classmethod
    def clean_optional_name(cls, value: str | None) -> str | None:
        if value is None:
            return value
        value = value.strip()
        if not value:
            raise ValueError("Full name cannot be blank")
        return value

    @model_validator(mode="after")
    def require_current_password_for_password_change(self) -> "ProfileUpdate":
        if self.new_password is not None and self.current_password is None:
            raise ValueError("Current password is required to change password")
        if (
            self.new_password is not None
            and self.new_password_confirmation is not None
            and self.new_password != self.new_password_confirmation
        ):
            raise ValueError("Passwords do not match")
        return self


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    token: str = Field(min_length=32, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)
    new_password_confirmation: str | None = Field(default=None, min_length=8, max_length=128)

    @model_validator(mode="after")
    def passwords_match(self) -> "PasswordResetConfirm":
        if (
            self.new_password_confirmation is not None
            and self.new_password != self.new_password_confirmation
        ):
            raise ValueError("Passwords do not match")
        return self


class MovieOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    description: str | None
    director: str | None
    casts: str | None
    genre: str | None
    duration_minutes: int
    language: str | None
    age_rating: str | None
    trailer_url: str | None
    poster_url: str | None
    backdrop_url: str | None = None
    release_date: date | None = None
    vote_average: float | None = None
    status: str


class CinemaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    address: str
    status: str


class FoodOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    category: str
    price: Decimal
    image_url: str | None


class ShowtimeOut(BaseModel):
    id: uuid.UUID
    movie_id: uuid.UUID
    movie_title: str
    cinema_id: uuid.UUID
    cinema_name: str
    hall_id: uuid.UUID
    hall_name: str
    start_at: datetime
    end_at: datetime
    language: str | None
    base_price: Decimal
    available_seats: int


class SeatOut(BaseModel):
    id: uuid.UUID
    row_label: str
    seat_number: int
    seat_type: str
    price: Decimal
    status: Literal["available", "held", "sold"]


class SeatMapShowtime(BaseModel):
    movie_title: str
    cinema_name: str
    hall_name: str
    start_at: datetime
    base_price: Decimal
    language: str | None
    age_rating: str | None
    poster_url: str | None
    duration_minutes: int
    genre: str | None


class SeatMapOut(BaseModel):
    showtime_id: uuid.UUID
    showtime: SeatMapShowtime
    hold_expires_in_minutes: int
    seats: list[SeatOut]


class SeatHoldRequest(BaseModel):
    seat_ids: list[uuid.UUID] = Field(min_length=1, max_length=20)

    @model_validator(mode="after")
    def unique_seats(self) -> "SeatHoldRequest":
        if len(set(self.seat_ids)) != len(self.seat_ids):
            raise ValueError("Seat IDs must be unique")
        return self


class SeatHoldOut(BaseModel):
    hold_ids: list[uuid.UUID]
    seat_ids: list[uuid.UUID]
    expires_at: datetime


class SmartSeatRequest(BaseModel):
    count: int = Field(ge=1, le=8)
    together: bool = True
    preferred_zone: Literal["front", "middle", "back"] | None = None
    preferred_seat_type: Literal["standard", "vip", "couple"] | None = None


class SmartSeatOut(BaseModel):
    recommendations: list[list[uuid.UUID]]
    seats_together: bool


class FoodQuantity(BaseModel):
    food_item_id: uuid.UUID
    quantity: int = Field(ge=1, le=20)


class OrderCreateRequest(BaseModel):
    showtime_id: uuid.UUID
    seat_ids: list[uuid.UUID] = Field(min_length=1, max_length=8)
    food_items: list[FoodQuantity] = Field(default_factory=list, max_length=20)
    voucher_code: str | None = Field(default=None, max_length=40)

    @model_validator(mode="after")
    def unique_seats(self) -> "OrderCreateRequest":
        if len(set(self.seat_ids)) != len(self.seat_ids):
            raise ValueError("Seat IDs must be unique")
        food_ids = [item.food_item_id for item in self.food_items]
        if len(set(food_ids)) != len(food_ids):
            raise ValueError("Food items must be unique; combine quantities")
        return self


class VoucherPreviewRequest(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    subtotal: Decimal = Field(ge=0)


class VoucherPreviewOut(BaseModel):
    code: str
    voucher_type: Literal["fixed", "percent"]
    discount: Decimal


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    item_type: str
    ref_id: uuid.UUID
    item_name: str | None = None
    quantity: int
    unit_price: Decimal
    amount: Decimal


class AdminOrderOut(BaseModel):
    id: uuid.UUID
    order_code: str
    showtime_id: uuid.UUID
    movie_title: str | None = None
    cinema_name: str | None = None
    hall_name: str | None = None
    showtime_start_at: datetime | None = None
    subtotal: Decimal
    discount: Decimal
    total: Decimal
    payment_status: str
    order_status: str
    created_at: datetime
    items: list[OrderItemOut] = Field(default_factory=list)
    seat_ids: list[uuid.UUID] = Field(default_factory=list)
    seat_labels: list[str] = Field(default_factory=list)
    user_email: str | None = None
    user_full_name: str | None = None


class OrderOut(AdminOrderOut):
    ticket_codes: list[str] = Field(default_factory=list)


class PaymentRequest(BaseModel):
    idempotency_key: str = Field(min_length=16, max_length=80, pattern=r"^[A-Za-z0-9._:-]+$")
    payment_method: Literal["mock_card", "mock_wallet", "mock_cash"] = "mock_card"
    simulated_result: Literal["succeeded", "failed"] = "succeeded"


class PaymentOut(BaseModel):
    payment_id: uuid.UUID
    order_id: uuid.UUID
    status: str
    amount: Decimal
    ticket_codes: list[str] = Field(default_factory=list)
    qr_tokens: list[str] = Field(default_factory=list)


class TicketOut(BaseModel):
    ticket_code: str
    status: str
    movie_title: str
    cinema_name: str
    hall_name: str
    start_at: datetime
    seat_label: str
    seat_type: str | None = None
    qr_token: str
    checked_in_at: datetime | None
    poster_url: str | None = None


class CheckInRequest(BaseModel):
    """Either the signed QR token (scanned) or the ticket code (typed by staff when the QR cannot be read)."""

    qr_token: str | None = Field(default=None, min_length=50, max_length=256)
    ticket_code: str | None = Field(default=None, min_length=4, max_length=40)
    showtime_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def require_one_identifier(self) -> "CheckInRequest":
        if (self.qr_token is None) == (self.ticket_code is None):
            raise ValueError("Provide exactly one of qr_token or ticket_code")
        return self


class CheckInOut(BaseModel):
    result: Literal["checked_in", "already_used"]
    ticket_code: str
    movie_title: str
    showtime_start: datetime
    seat_label: str
    checked_in_at: datetime
    cinema_name: str | None = None
    hall_name: str | None = None
    seat_type: str | None = None


class AdminMovieCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: str | None = None
    director: str | None = Field(default=None, max_length=160)
    casts: str | None = None
    genre: str | None = Field(default=None, max_length=120)
    duration_minutes: int = Field(gt=0, le=600)
    language: str | None = Field(default=None, max_length=80)
    age_rating: str | None = Field(default=None, max_length=20)
    trailer_url: str | None = Field(default=None, max_length=2048)
    poster_url: str | None = Field(default=None, max_length=2048)
    backdrop_url: str | None = Field(default=None, max_length=2048)
    release_date: date | None = None
    vote_average: float | None = Field(default=None, ge=0, le=10)
    status: Literal["now_showing", "coming_soon", "inactive"] = "coming_soon"

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Movie title cannot be blank")
        return value


class AdminMovieUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    description: str | None = None
    director: str | None = Field(default=None, max_length=160)
    casts: str | None = None
    genre: str | None = Field(default=None, max_length=120)
    duration_minutes: int | None = Field(default=None, gt=0, le=600)
    language: str | None = Field(default=None, max_length=80)
    age_rating: str | None = Field(default=None, max_length=20)
    trailer_url: str | None = Field(default=None, max_length=2048)
    poster_url: str | None = Field(default=None, max_length=2048)
    backdrop_url: str | None = Field(default=None, max_length=2048)
    release_date: date | None = None
    vote_average: float | None = Field(default=None, ge=0, le=10)
    status: Literal["now_showing", "coming_soon", "inactive"] | None = None


class AdminFoodCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=80)
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    stock: int = Field(ge=0)
    image_url: str | None = Field(default=None, max_length=2048)
    status: Literal["active", "inactive"] = "active"

    @field_validator("name", "category")
    @classmethod
    def clean_food_fields(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Food name and category cannot be blank")
        return value


class AdminFoodUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    stock: int | None = Field(default=None, ge=0)
    image_url: str | None = Field(default=None, max_length=2048)
    status: Literal["active", "inactive"] | None = None


class AdminCinemaCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    address: str = Field(min_length=1, max_length=500)


class AdminCinemaUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    address: str | None = Field(default=None, min_length=1, max_length=500)
    status: Literal["active", "inactive"] | None = None


class AdminHallCreate(BaseModel):
    cinema_id: uuid.UUID
    name: str = Field(min_length=1, max_length=100)
    hall_type: str = Field(min_length=1, max_length=60)
    rows_count: int = Field(gt=0, le=100)
    columns_count: int = Field(gt=0, le=100)


class AdminHallStatusUpdate(BaseModel):
    status: Literal["active", "inactive"]


class AdminHallUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    hall_type: str | None = Field(default=None, min_length=1, max_length=60)
    rows_count: int | None = Field(default=None, gt=0, le=100)
    columns_count: int | None = Field(default=None, gt=0, le=100)

    @field_validator("name", "hall_type")
    @classmethod
    def clean_hall_fields(cls, value: str | None) -> str | None:
        if value is None:
            return value
        value = value.strip()
        if not value:
            raise ValueError("Hall name and type cannot be blank")
        return value

    @model_validator(mode="after")
    def reject_null_values(self) -> "AdminHallUpdate":
        if any(value is None for value in self.model_dump(exclude_unset=True).values()):
            raise ValueError("Hall fields cannot be null")
        return self


class AdminSeatStatusUpdate(BaseModel):
    status: Literal["active", "inactive"]


class AdminSeatCreate(BaseModel):
    row_label: str = Field(min_length=1, max_length=8)
    seat_number: int = Field(gt=0)
    seat_type: Literal["standard", "vip", "couple", "accessible"] = "standard"
    price_modifier: Decimal = Field(default=Decimal("0"), ge=0, max_digits=10, decimal_places=2)
    status: Literal["active", "inactive"] = "active"


class AdminSeatLayoutCreate(BaseModel):
    seats: list[AdminSeatCreate] = Field(max_length=1000)
    rows_count: int | None = Field(default=None, gt=0, le=100)
    columns_count: int | None = Field(default=None, gt=0, le=100)

    @model_validator(mode="after")
    def unique_seats(self) -> "AdminSeatLayoutCreate":
        if (self.rows_count is None) != (self.columns_count is None):
            raise ValueError("Both hall dimensions must be provided together")
        keys = [(seat.row_label, seat.seat_number) for seat in self.seats]
        if len(set(keys)) != len(keys):
            raise ValueError("Seat positions must be unique")
        return self


class AdminShowtimeCreate(BaseModel):
    movie_id: uuid.UUID
    hall_id: uuid.UUID
    start_at: datetime
    end_at: datetime
    base_price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    language: str | None = Field(default=None, max_length=80)

    @model_validator(mode="after")
    def check_times(self) -> "AdminShowtimeCreate":
        if self.start_at.tzinfo is None or self.end_at.tzinfo is None:
            raise ValueError("Showtime timestamps must include a timezone")
        if self.end_at <= self.start_at:
            raise ValueError("Showtime end must be after start")
        return self


class AdminUserUpdate(BaseModel):
    role: Literal["customer", "staff", "admin"] | None = None
    status: Literal["active", "inactive", "locked"] | None = None


class AdminVoucherCreate(BaseModel):
    code: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    voucher_type: Literal["fixed", "percent"]
    value: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    min_order: Decimal = Field(default=Decimal("0"), ge=0, max_digits=10, decimal_places=2)
    max_discount: Decimal = Field(default=Decimal("0"), ge=0, max_digits=10, decimal_places=2)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    usage_limit: int | None = Field(default=None, ge=0)
    status: Literal["active", "inactive"] = "active"

    @model_validator(mode="after")
    def validate_voucher(self) -> "AdminVoucherCreate":
        if self.voucher_type == "percent" and self.value > 100:
            raise ValueError("Percentage voucher value cannot exceed 100")
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("Voucher end must be after start")
        return self


class AdminVoucherUpdate(BaseModel):
    value: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    min_order: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    max_discount: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    usage_limit: int | None = Field(default=None, ge=0)
    status: Literal["active", "inactive"] | None = None

    @model_validator(mode="after")
    def check_date_range(self) -> "AdminVoucherUpdate":
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("Voucher end must be after start")
        return self


class PublicVoucherOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    voucher_type: str
    value: Decimal
    min_order: Decimal
    max_discount: Decimal
    starts_at: datetime | None
    ends_at: datetime | None
    usage_limit: int | None
    usage_count: int
    status: str


class AdminFoodOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    category: str
    price: Decimal
    stock: int
    image_url: str | None
    status: str


class AdminHallOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cinema_id: uuid.UUID
    name: str
    hall_type: str
    rows_count: int
    columns_count: int
    status: str


class AdminCinemaWithHallsOut(BaseModel):
    id: uuid.UUID
    name: str
    address: str
    status: str
    halls: list[AdminHallOut] = Field(default_factory=list)


class AdminSeatOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    hall_id: uuid.UUID
    row_label: str
    seat_number: int
    seat_type: str
    price_modifier: Decimal
    status: str


class AdminSeatUpdate(BaseModel):
    seat_type: Literal["standard", "vip", "couple", "accessible"] | None = None
    price_modifier: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    status: Literal["active", "inactive"] | None = None


class AdminShowtimeUpdate(BaseModel):
    movie_id: uuid.UUID | None = None
    hall_id: uuid.UUID | None = None
    start_at: datetime | None = None
    end_at: datetime | None = None
    base_price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    language: str | None = Field(default=None, max_length=80)
    status: Literal["scheduled", "cancelled", "completed"] | None = None

    @model_validator(mode="after")
    def check_times(self) -> "AdminShowtimeUpdate":
        if self.start_at is not None and self.start_at.tzinfo is None:
            raise ValueError("Showtime timestamps must include a timezone")
        if self.end_at is not None and self.end_at.tzinfo is None:
            raise ValueError("Showtime timestamps must include a timezone")
        if self.start_at is not None and self.end_at is not None and self.end_at <= self.start_at:
            raise ValueError("Showtime end must be after start")
        return self


class AdminShowtimeOut(BaseModel):
    id: uuid.UUID
    movie_id: uuid.UUID
    movie_title: str
    cinema_id: uuid.UUID
    cinema_name: str
    hall_id: uuid.UUID
    hall_name: str
    start_at: datetime
    end_at: datetime
    base_price: Decimal
    language: str | None
    status: str
    sold_seats: int = 0
    capacity: int = 0


class TopMoviePoint(BaseModel):
    movie_id: uuid.UUID
    movie_title: str
    revenue: Decimal
    tickets_sold: int


class ShowtimeOccupancyPoint(BaseModel):
    showtime_id: uuid.UUID
    movie_title: str
    cinema_name: str
    hall_name: str
    start_at: datetime
    tickets_sold: int
    capacity: int
    occupancy_rate: Decimal


class DashboardOut(BaseModel):
    revenue: Decimal
    tickets_sold: int
    paid_orders: int
    occupancy_rate: Decimal
    revenue_by_day: list[dict[str, str | Decimal | int]]
    top_movies: list[TopMoviePoint] = Field(default_factory=list)
    showtime_occupancy: list[ShowtimeOccupancyPoint] = Field(default_factory=list)
