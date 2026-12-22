import os
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

database_path = Path(tempfile.gettempdir()) / f"cinego-test-{uuid.uuid4().hex}.db"
os.environ["DATABASE_URL"] = f"sqlite:///{database_path.as_posix()}"
os.environ["JWT_SECRET"] = "test-jwt-secret-at-least-32-characters"
os.environ["QR_SIGNING_SECRET"] = "test-qr-signing-secret-at-least-32"
os.environ["ENVIRONMENT"] = "test"
os.environ["CORS_ORIGINS"] = "http://localhost:3000"

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import DateTime, event, select
from sqlalchemy.exc import SQLAlchemyError

from app.config import Settings
from app.db import Base, SessionLocal, engine
from app.main import app
from app.models import Cinema, FoodItem, Hall, Movie, Order, OrderItem, Payment, Seat, SeatHold, Showtime, Ticket, User, Voucher
from app.schemas import OrderItemOut, RegisterRequest
from app.security import hash_password, sign_ticket, verify_password, verify_ticket_token


@event.listens_for(Base, "load", propagate=True)
def _sqlite_datetime_timezone_utc(target, context):
    for col in target.__table__.columns:
        if isinstance(col.type, DateTime) and getattr(target, col.name, None) is not None:
            val = getattr(target, col.name)
            if isinstance(val, datetime) and val.tzinfo is None:
                setattr(target, col.name, val.replace(tzinfo=timezone.utc))


@pytest.fixture(scope="module", autouse=True)
def create_test_schema():
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)
    engine.dispose()
    try:
        database_path.unlink()
    except FileNotFoundError:
        pass


def test_liveness_and_readiness() -> None:
    with TestClient(app) as client:
        assert client.get("/health/live").json() == {"status": "alive"}
        assert client.get("/health/ready").json() == {"status": "ready"}


def test_settings_env_file_is_resolved_from_backend_directory() -> None:
    env_file = Path(Settings.model_config["env_file"])
    assert env_file == Path(__file__).resolve().parents[1] / ".env"


def test_readiness_returns_503_when_database_is_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    class FailingSession:
        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def execute(self, *_args, **_kwargs):
            raise SQLAlchemyError("database unavailable")

    monkeypatch.setattr("app.main.SessionLocal", lambda: FailingSession())
    with TestClient(app) as client:
        response = client.get("/health/ready")
    assert response.status_code == 503
    assert response.json()["status"] == "unavailable"


def test_admin_endpoint_requires_authentication() -> None:
    with TestClient(app) as client:
        response = client.get("/api/v1/admin/dashboard")
    assert response.status_code == 401


def test_customer_registration_login_and_logout() -> None:
    with TestClient(app) as client:
        registered = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Test Customer",
                "email": "customer@example.com",
                "phone": "+84123456789",
                "password": "StrongPassword123",
                "password_confirmation": "StrongPassword123",
            },
        )
        assert registered.status_code == 201
        assert "password_hash" not in registered.json()

        login = client.post(
            "/api/v1/auth/login",
            json={"email": "CUSTOMER@example.com", "password": "StrongPassword123"},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        assert client.get("/api/v1/auth/me", headers=headers).json()["role"] == "customer"
        assert client.get("/api/v1/admin/users", headers=headers).status_code == 403
        assert client.post("/api/v1/auth/logout", headers=headers).status_code == 204
        assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_admin_access_is_role_gated() -> None:
    with engine.begin() as connection:
        connection.execute(
            User.__table__.insert().values(
                full_name="Test Admin",
                email="admin@example.com",
                password_hash=hash_password("AdminPassword123"),
                role="admin",
                status="active",
            )
        )
    with TestClient(app) as client:
        login = client.post(
            "/api/v1/auth/login",
            json={"email": "admin@example.com", "password": "AdminPassword123"},
        )
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        assert client.get("/api/v1/admin/users", headers=headers).status_code == 200
        dashboard = client.get("/api/v1/admin/dashboard", headers=headers)
        assert dashboard.status_code == 200
        assert dashboard.json()["paid_orders"] == 0


def test_admin_lock_is_reported_only_after_password_verification() -> None:
    admin = {"email": "lock-admin@example.com", "password": "AdminPass123"}
    customer = {"email": "locked@example.com", "password": "CustomerPass123"}
    with SessionLocal() as db:
        db.add(User(full_name="Admin", email=admin["email"], password_hash=hash_password(admin["password"]), role="admin"))
        user = User(full_name="Customer", email=customer["email"], password_hash=hash_password(customer["password"]))
        db.add(user)
        db.commit()
        user_url = f"/api/v1/admin/users/{user.id}"

    with TestClient(app) as client:
        login_url = "/api/v1/auth/login"
        token = client.post(login_url, json=admin).json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        assert client.patch(user_url, headers=headers, json={"status": "locked"}).status_code == 200

        wrong = client.post(login_url, json={**customer, "password": "WrongPass123"})
        assert wrong.status_code == 401
        assert wrong.json() == {"detail": "Invalid email or password"}
        locked = client.post(login_url, json=customer)
        assert locked.status_code == 401
        assert locked.json() == {"detail": "Account locked by administrator"}

        assert client.patch(user_url, headers=headers, json={"status": "active"}).status_code == 200
        assert client.post(login_url, json=customer).status_code == 200


def test_registration_requires_matching_strong_password() -> None:
    try:
        RegisterRequest(
            full_name="CineGo User",
            email="user@example.com",
            password="Password123",
            password_confirmation="Different123",
        )
    except ValidationError:
        return
    raise AssertionError("mismatched passwords must fail validation")


def test_passwords_are_hashed_and_qr_tokens_are_signed() -> None:
    password = "correct-horse-battery-staple"
    encoded = hash_password(password)
    assert encoded != password
    assert verify_password(password, encoded)
    assert not verify_password("incorrect-password", encoded)

    ticket_id = uuid.uuid4()
    token = sign_ticket(ticket_id)
    assert verify_ticket_token(token) == ticket_id
    assert verify_ticket_token(token[:-1] + ("0" if token[-1] != "0" else "1")) is None


def test_production_configuration_rejects_wildcard_cors() -> None:
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            environment="production",
            database_url="postgresql+psycopg://user:pass@localhost/db",
            jwt_secret="test-jwt-secret-at-least-32-characters",
            qr_signing_secret="test-qr-signing-secret-at-least-32",
            cors_origins=["*"],
        )


def test_order_item_out_from_orm_attributes() -> None:
    item_id = uuid.uuid4()
    ref_id = uuid.uuid4()
    order_id = uuid.uuid4()
    orm_item = OrderItem(
        id=item_id,
        order_id=order_id,
        item_type="food",
        ref_id=ref_id,
        quantity=3,
        unit_price=Decimal("45000"),
        amount=Decimal("135000"),
    )
    validated = OrderItemOut.model_validate(orm_item)
    assert validated.id == item_id
    assert validated.item_type == "food"
    assert validated.ref_id == ref_id
    assert validated.quantity == 3
    assert validated.unit_price == Decimal("45000")
    assert validated.amount == Decimal("135000")


def test_create_order_with_food_items_and_get_orders() -> None:
    customer_email = f"order-food-{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongPassword123"
    with TestClient(app) as client:
        register_res = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Food Customer",
                "email": customer_email,
                "phone": "+84987654321",
                "password": password,
                "password_confirmation": password,
            },
        )
        assert register_res.status_code == 201
        customer_id = uuid.UUID(register_res.json()["id"])

        login_res = client.post(
            "/api/v1/auth/login",
            json={"email": customer_email, "password": password},
        )
        assert login_res.status_code == 200
        auth_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        now = datetime.now(timezone.utc)
        with SessionLocal() as db:
            movie = Movie(
                title=f"Movie {uuid.uuid4().hex[:6]}",
                duration_minutes=120,
                status="now_showing",
            )
            cinema = Cinema(name=f"Cinema {uuid.uuid4().hex[:6]}", address="123 Cinema Way", status="active")
            db.add_all([movie, cinema])
            db.flush()

            hall = Hall(
                cinema_id=cinema.id,
                name="Hall A",
                hall_type="standard",
                rows_count=5,
                columns_count=5,
                status="active",
            )
            db.add(hall)
            db.flush()

            seat = Seat(
                hall_id=hall.id,
                row_label="B",
                seat_number=3,
                seat_type="standard",
                price_modifier=Decimal("0"),
                status="active",
            )
            food1 = FoodItem(
                name="Bắp rang bơ phô mai",
                category="Bắp",
                price=Decimal("65000"),
                stock=50,
                status="active",
            )
            food2 = FoodItem(
                name="Coca-Cola L",
                category="Nước",
                price=Decimal("35000"),
                stock=50,
                status="active",
            )
            db.add_all([seat, food1, food2])
            db.flush()

            showtime = Showtime(
                movie_id=movie.id,
                hall_id=hall.id,
                start_at=now + timedelta(days=1),
                end_at=now + timedelta(days=1, hours=2),
                base_price=Decimal("80000"),
                status="scheduled",
            )
            db.add(showtime)
            db.flush()

            hold = SeatHold(
                showtime_id=showtime.id,
                seat_id=seat.id,
                user_id=customer_id,
                expires_at=now + timedelta(minutes=10),
            )
            db.add(hold)
            db.commit()

            showtime_id = str(showtime.id)
            seat_id = str(seat.id)
            food1_id = str(food1.id)
            food2_id = str(food2.id)

        # POST /orders with food_items -> 201 Created and items contains the food items
        order_payload = {
            "showtime_id": showtime_id,
            "seat_ids": [seat_id],
            "food_items": [
                {"food_item_id": food1_id, "quantity": 2},
                {"food_item_id": food2_id, "quantity": 1},
            ],
        }
        create_res = client.post("/api/v1/orders", json=order_payload, headers=auth_headers)
        assert create_res.status_code == 201, create_res.text
        order_data = create_res.json()

        assert order_data["showtime_id"] == showtime_id
        assert order_data["seat_ids"] == [seat_id]
        assert order_data["ticket_codes"] == []
        assert len(order_data["items"]) == 2

        items_by_ref = {item["ref_id"]: item for item in order_data["items"]}
        assert food1_id in items_by_ref
        assert items_by_ref[food1_id]["item_type"] == "food"
        assert items_by_ref[food1_id]["quantity"] == 2
        assert Decimal(str(items_by_ref[food1_id]["unit_price"])) == Decimal("65000")
        assert Decimal(str(items_by_ref[food1_id]["amount"])) == Decimal("130000")

        assert food2_id in items_by_ref
        assert items_by_ref[food2_id]["item_type"] == "food"
        assert items_by_ref[food2_id]["quantity"] == 1
        assert Decimal(str(items_by_ref[food2_id]["unit_price"])) == Decimal("35000")
        assert Decimal(str(items_by_ref[food2_id]["amount"])) == Decimal("35000")

        # Subtotal & Total = 80000 (seat) + 130000 (food1) + 35000 (food2) = 245000
        assert Decimal(str(order_data["subtotal"])) == Decimal("245000")
        assert Decimal(str(order_data["total"])) == Decimal("245000")

        # GET /orders -> 200 OK and items contains the food items
        list_res = client.get("/api/v1/orders", headers=auth_headers)
        assert list_res.status_code == 200
        orders_list = list_res.json()
        assert len(orders_list) >= 1
        matched_order = next((o for o in orders_list if o["id"] == order_data["id"]), None)
        assert matched_order is not None
        assert len(matched_order["items"]) == 2
        list_items_by_ref = {item["ref_id"]: item for item in matched_order["items"]}
        assert food1_id in list_items_by_ref
        assert list_items_by_ref[food1_id]["quantity"] == 2
        assert food2_id in list_items_by_ref
        assert list_items_by_ref[food2_id]["quantity"] == 1


def test_tickets_endpoints_include_poster_url() -> None:
    customer_email = f"ticket-poster-{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongPassword123"
    with TestClient(app) as client:
        register_res = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Poster Customer",
                "email": customer_email,
                "phone": "+84911223344",
                "password": password,
                "password_confirmation": password,
            },
        )
        assert register_res.status_code == 201
        customer_id = uuid.UUID(register_res.json()["id"])

        login_res = client.post(
            "/api/v1/auth/login",
            json={"email": customer_email, "password": password},
        )
        assert login_res.status_code == 200
        auth_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        now = datetime.now(timezone.utc)
        sample_poster = "https://image.tmdb.org/t/p/w500/sample-poster.jpg"
        with SessionLocal() as db:
            movie = Movie(
                title=f"Movie With Poster {uuid.uuid4().hex[:6]}",
                duration_minutes=120,
                status="now_showing",
                poster_url=sample_poster,
            )
            cinema = Cinema(name=f"Cinema {uuid.uuid4().hex[:6]}", address="456 Movie Blvd", status="active")
            db.add_all([movie, cinema])
            db.flush()

            hall = Hall(
                cinema_id=cinema.id,
                name="Hall 1",
                hall_type="standard",
                rows_count=5,
                columns_count=5,
                status="active",
            )
            db.add(hall)
            db.flush()

            seat = Seat(
                hall_id=hall.id,
                row_label="C",
                seat_number=7,
                seat_type="standard",
                price_modifier=Decimal("0"),
                status="sold",
            )
            db.add(seat)
            db.flush()

            showtime = Showtime(
                movie_id=movie.id,
                hall_id=hall.id,
                start_at=now + timedelta(days=2),
                end_at=now + timedelta(days=2, hours=2),
                base_price=Decimal("90000"),
                status="scheduled",
            )
            db.add(showtime)
            db.flush()

            order = Order(
                order_code=f"ORD-{uuid.uuid4().hex[:8].upper()}",
                user_id=customer_id,
                showtime_id=showtime.id,
                subtotal=Decimal("90000"),
                discount=Decimal("0"),
                total=Decimal("90000"),
                payment_status="paid",
                order_status="confirmed",
            )
            db.add(order)
            db.flush()

            ticket = Ticket(
                ticket_code=f"TK-{uuid.uuid4().hex[:8].upper()}",
                order_id=order.id,
                showtime_id=showtime.id,
                seat_id=seat.id,
                status="issued",
            )
            db.add(ticket)
            db.commit()

            order_id = str(order.id)
            ticket_code = ticket.ticket_code

        # Paid order detail includes its issued ticket codes for direct QR handoff
        order_detail_res = client.get(f"/api/v1/orders/{order_id}", headers=auth_headers)
        assert order_detail_res.status_code == 200
        assert order_detail_res.json()["ticket_codes"] == [ticket_code]

        # Test list endpoint: GET /api/v1/tickets
        list_res = client.get("/api/v1/tickets", headers=auth_headers)
        assert list_res.status_code == 200
        tickets_data = list_res.json()
        assert len(tickets_data) == 1
        assert "poster_url" in tickets_data[0]
        assert tickets_data[0]["poster_url"] == sample_poster
        assert tickets_data[0]["ticket_code"] == ticket_code
        assert tickets_data[0]["seat_type"] == "standard"

        # Test detail endpoint: GET /api/v1/tickets/{ticket_code}
        detail_res = client.get(f"/api/v1/tickets/{ticket_code}", headers=auth_headers)
        assert detail_res.status_code == 200
        detail_data = detail_res.json()
        assert "poster_url" in detail_data
        assert detail_data["poster_url"] == sample_poster
        assert detail_data["ticket_code"] == ticket_code
        qr_token = detail_data["qr_token"]

        # Staff check-in: customers are refused
        assert client.post("/api/v1/staff/check-in", json={"qr_token": qr_token}, headers=auth_headers).status_code == 403

        staff_email = f"staff-{uuid.uuid4().hex[:8]}@example.com"
        with SessionLocal() as db:
            db.add(
                User(
                    full_name="Gate Staff",
                    email=staff_email,
                    password_hash=hash_password("StaffPassword123"),
                    role="staff",
                    status="active",
                )
            )
            db.commit()
        staff_login = client.post("/api/v1/auth/login", json={"email": staff_email, "password": "StaffPassword123"})
        staff_headers = {"Authorization": f"Bearer {staff_login.json()['access_token']}"}

        first = client.post("/api/v1/staff/check-in", json={"qr_token": qr_token}, headers=staff_headers)
        assert first.status_code == 200
        assert first.json()["result"] == "checked_in"
        assert first.json()["seat_label"] == "C7"
        assert first.json()["hall_name"] == "Hall 1"
        assert first.json()["cinema_name"] is not None

        # Typed ticket code (any case) finds the same ticket, which is now used
        again = client.post(
            "/api/v1/staff/check-in", json={"ticket_code": ticket_code.lower()}, headers=staff_headers
        )
        assert again.status_code == 200
        assert again.json()["result"] == "already_used"

        assert (
            client.post("/api/v1/staff/check-in", json={"ticket_code": "TK-NOPE1234"}, headers=staff_headers).status_code
            == 404
        )
        both = client.post(
            "/api/v1/staff/check-in", json={"qr_token": qr_token, "ticket_code": ticket_code}, headers=staff_headers
        )
        assert both.status_code == 422

def test_password_reset_profile_update_and_session_revocation() -> None:
    email = f"reset-{uuid.uuid4().hex[:8]}@example.com"
    with TestClient(app) as client:
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Reset User",
                "email": email,
                "phone": "0901112222",
                "password": "OldPassword123",
                "password_confirmation": "OldPassword123",
            },
        )
        assert reg.status_code == 201

        login = client.post("/api/v1/auth/login", json={"email": email, "password": "OldPassword123"})
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        # Update name & password
        patch = client.patch(
            "/api/v1/auth/me",
            headers=headers,
            json={
                "full_name": "Updated Name",
                "current_password": "OldPassword123",
                "new_password": "NewPassword123",
                "new_password_confirmation": "NewPassword123",
            },
        )
        assert patch.status_code == 200
        assert patch.json()["full_name"] == "Updated Name"

        # Old session was revoked upon password change
        assert client.get("/api/v1/auth/me", headers=headers).status_code == 401

        # Password reset request in non-production demo mode returns demo_token
        req_reset = client.post("/api/v1/auth/password-reset/request", json={"email": email})
        assert req_reset.status_code == 202
        demo_token = req_reset.json().get("demo_token")
        assert demo_token and len(demo_token) >= 32

        # Mismatched confirmation fails
        bad_confirm = client.post(
            "/api/v1/auth/password-reset/confirm",
            json={
                "token": demo_token,
                "new_password": "FinalPassword123",
                "new_password_confirmation": "Mismatch123",
            },
        )
        assert bad_confirm.status_code == 422

        confirm = client.post(
            "/api/v1/auth/password-reset/confirm",
            json={
                "token": demo_token,
                "new_password": "FinalPassword123",
                "new_password_confirmation": "FinalPassword123",
            },
        )
        assert confirm.status_code == 204

        login_final = client.post(
            "/api/v1/auth/login", json={"email": email, "password": "FinalPassword123"}
        )
        assert login_final.status_code == 200


def test_catalog_language_vouchers_smart_seat_staff_checkin_and_admin_crud() -> None:
    from app.models import Voucher

    staff_email = f"staff-{uuid.uuid4().hex[:8]}@example.com"
    admin_email = f"adm-{uuid.uuid4().hex[:8]}@example.com"
    cust_email = f"cust-{uuid.uuid4().hex[:8]}@example.com"
    now = datetime.now(timezone.utc)

    with engine.begin() as conn:
        conn.execute(
            User.__table__.insert().values(
                full_name="Staff Gate",
                email=staff_email,
                password_hash=hash_password("StaffPass123"),
                role="staff",
                status="active",
            )
        )
        conn.execute(
            User.__table__.insert().values(
                full_name="Super Admin",
                email=admin_email,
                password_hash=hash_password("AdminPass123"),
                role="admin",
                status="active",
            )
        )

    with TestClient(app) as client:
        assert (
            client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "Smart Customer",
                    "email": cust_email,
                    "password": "CustPass123",
                    "password_confirmation": "CustPass123",
                },
            ).status_code
            == 201
        )
        cust_headers = {
            "Authorization": f"Bearer {client.post('/api/v1/auth/login', json={'email': cust_email, 'password': 'CustPass123'}).json()['access_token']}"
        }
        staff_headers = {
            "Authorization": f"Bearer {client.post('/api/v1/auth/login', json={'email': staff_email, 'password': 'StaffPass123'}).json()['access_token']}"
        }
        admin_headers = {
            "Authorization": f"Bearer {client.post('/api/v1/auth/login', json={'email': admin_email, 'password': 'AdminPass123'}).json()['access_token']}"
        }

        with SessionLocal() as db:
            m1 = Movie(title="Lang Film VI", duration_minutes=110, language="vi", status="now_showing")
            m2 = Movie(title="Lang Film EN", duration_minutes=120, language="en", status="now_showing")
            c1 = Cinema(name="Cine Test", address="Addr 1", status="active")
            db.add_all([m1, m2, c1])
            db.flush()
            h1 = Hall(cinema_id=c1.id, name="Hall X", hall_type="2D", rows_count=1, columns_count=5, status="active")
            db.add(h1)
            db.flush()
            seats = [
                Seat(hall_id=h1.id, row_label="A", seat_number=i, seat_type="standard", price_modifier=Decimal("0"), status="active")
                for i in range(1, 6)
            ]
            db.add_all(seats)
            db.flush()
            st_future = Showtime(
                movie_id=m1.id,
                hall_id=h1.id,
                start_at=now + timedelta(hours=3),
                end_at=now + timedelta(hours=5),
                base_price=Decimal("90000"),
                status="scheduled",
            )
            st_past = Showtime(
                movie_id=m2.id,
                hall_id=h1.id,
                start_at=now - timedelta(hours=5),
                end_at=now - timedelta(hours=3),
                base_price=Decimal("90000"),
                status="scheduled",
            )
            v_active = Voucher(
                code=f"PROMO{uuid.uuid4().hex[:5].upper()}",
                voucher_type="percent",
                value=Decimal("10"),
                min_order=Decimal("50000"),
                max_discount=Decimal("30000"),
                status="active",
            )
            db.add_all([st_future, st_past, v_active])
            db.commit()
            h1_id = str(h1.id)
            st_future_id = str(st_future.id)
            st_past_id = str(st_past.id)
            seat1_id = str(seats[0].id)
            seat2_id = str(seats[1].id)
            seat5_id = str(seats[4].id)
            promo_code = v_active.code

        # Language filter & public vouchers
        vi_movies = client.get("/api/v1/movies?language=vi").json()["items"]
        assert any(m["title"] == "Lang Film VI" for m in vi_movies)
        assert all(m["language"] == "vi" for m in vi_movies)
        assert any(v["code"] == promo_code for v in client.get("/api/v1/vouchers").json())

        # Direct seat links need the booking summary without a prior movie lookup.
        seat_map = client.get(f"/api/v1/showtimes/{st_future_id}/seats").json()
        assert seat_map["showtime_id"] == st_future_id
        summary = seat_map["showtime"]
        assert summary["movie_title"] == "Lang Film VI"
        assert summary["cinema_name"] == "Cine Test"
        assert summary["hall_name"] == "Hall X"
        assert datetime.fromisoformat(summary["start_at"]) == now + timedelta(hours=3)
        assert Decimal(summary["base_price"]) == Decimal("90000")
        assert summary["duration_minutes"] == 110

        # Smart seat: requesting 2 seats in a 5-seat row avoids leaving A1/A5 orphaned
        ss = client.post(
            f"/api/v1/showtimes/{st_future_id}/smart-seat",
            headers=cust_headers,
            json={"count": 2, "together": True, "preferred_zone": "middle"},
        )
        assert ss.status_code == 200
        recs = ss.json()["recommendations"]
        assert recs and len(recs[0]) == 2
        assert recs[0] != [seat2_id, str(uuid.UUID(seat2_id))]  # picks A3-A4 or A2-A3 without leaving A1 isolated

        # Hold A1+A2, create order, pay, then check-in
        hold = client.post(
            f"/api/v1/showtimes/{st_future_id}/seat-holds",
            headers=cust_headers,
            json={"seat_ids": [seat1_id, seat2_id]},
        )
        assert hold.status_code == 201
        order_res = client.post(
            "/api/v1/orders",
            headers=cust_headers,
            json={"showtime_id": st_future_id, "seat_ids": [seat1_id, seat2_id], "food_items": []},
        )
        assert order_res.status_code == 201
        order_data = order_res.json()
        assert order_data["movie_title"] == "Lang Film VI"
        assert order_data["seat_labels"] == ["A1", "A2"]

        pay_res = client.post(
            f"/api/v1/orders/{order_data['id']}/payments",
            headers=cust_headers,
            json={"idempotency_key": f"idem-{uuid.uuid4().hex}", "payment_method": "mock_card", "simulated_result": "succeeded"},
        )
        assert pay_res.status_code == 200
        payment_id = pay_res.json()["payment_id"]
        qr_token = pay_res.json()["qr_tokens"][0]
        assert client.get(f"/api/v1/payments/{payment_id}", headers=cust_headers).status_code == 200

        # Staff showtimes + check-in + duplicate check-in
        assert len(client.get("/api/v1/staff/showtimes", headers=staff_headers).json()) >= 1
        ci1 = client.post("/api/v1/staff/check-in", headers=staff_headers, json={"qr_token": qr_token})
        assert ci1.status_code == 200
        assert ci1.json()["result"] == "checked_in"
        ci2 = client.post("/api/v1/staff/check-in", headers=staff_headers, json={"qr_token": qr_token})
        assert ci2.status_code == 200
        assert ci2.json()["result"] == "already_used"

        # Past showtime ticket auto-expires on GET /tickets
        with SessionLocal() as db:
            cust_user = db.scalar(select(User).where(User.email == cust_email))
            assert cust_user is not None
            past_order = Order(
                order_code=f"PAST{uuid.uuid4().hex[:6].upper()}",
                user_id=cust_user.id,
                showtime_id=uuid.UUID(st_past_id),
                subtotal=Decimal("90000"),
                discount=Decimal("0"),
                total=Decimal("90000"),
                payment_status="paid",
                order_status="confirmed",
            )
            db.add(past_order)
            db.flush()
            past_ticket = Ticket(
                order_id=past_order.id,
                showtime_id=uuid.UUID(st_past_id),
                seat_id=uuid.UUID(seat5_id),
                ticket_code=f"TKPAST{uuid.uuid4().hex[:5].upper()}",
                status="issued",
            )
            db.add(past_ticket)
            db.commit()
            past_code = past_ticket.ticket_code

        my_tickets = client.get("/api/v1/tickets", headers=cust_headers).json()
        expired_t = next(t for t in my_tickets if t["ticket_code"] == past_code)
        assert expired_t["status"] == "expired"

        # Admin list/edit/dashboard endpoints
        assert client.get("/api/v1/admin/movies", headers=admin_headers).status_code == 200
        assert client.get("/api/v1/admin/cinemas", headers=admin_headers).status_code == 200
        assert client.get("/api/v1/admin/food", headers=admin_headers).status_code == 200
        assert client.get("/api/v1/admin/vouchers", headers=admin_headers).status_code == 200
        assert len(client.get(f"/api/v1/admin/users?q={cust_email}", headers=admin_headers).json()) == 1
        admin_orders = client.get(f"/api/v1/admin/orders?q={order_data['order_code']}", headers=admin_headers).json()
        assert len(admin_orders) == 1
        assert "ticket_codes" not in admin_orders[0]
        assert client.patch(f"/api/v1/admin/seats/{seat1_id}", headers=admin_headers, json={"seat_type": "vip", "price_modifier": 20000}).status_code == 409
        assert client.patch(
            f"/api/v1/admin/halls/{h1_id}",
            headers=admin_headers,
            json={"columns_count": 1},
        ).status_code == 409
        hall_update = client.patch(
            f"/api/v1/admin/halls/{h1_id}",
            headers=admin_headers,
            json={"name": "Hall X Renovated", "columns_count": 6},
        )
        assert hall_update.status_code == 200
        assert hall_update.json()["name"] == "Hall X Renovated"
        layout_update = client.put(
            f"/api/v1/admin/halls/{h1_id}/seats",
            headers=admin_headers,
            json={
                "rows_count": 1,
                "columns_count": 6,
                "seats": [
                    {"row_label": "A", "seat_number": number}
                    for number in (1, 2, 4, 5, 6)
                ],
            },
        )
        assert layout_update.status_code == 201
        updated_layout = client.get(
            f"/api/v1/admin/halls/{h1_id}/seats", headers=admin_headers
        ).json()
        assert next(seat for seat in updated_layout if seat["seat_number"] == 3)["status"] == "inactive"
        assert next(seat for seat in updated_layout if seat["seat_number"] == 6)["status"] == "active"
        assert client.patch(f"/api/v1/admin/seats/{seat5_id}", headers=admin_headers, json={"seat_type": "vip", "price_modifier": 20000}).status_code == 200
        assert client.patch(f"/api/v1/admin/showtimes/{st_future_id}", headers=admin_headers, json={"base_price": 110000}).status_code == 200
        dash = client.get("/api/v1/admin/dashboard", headers=admin_headers).json()
        assert "top_movies" in dash and len(dash["top_movies"]) >= 1
        assert "showtime_occupancy" in dash and len(dash["showtime_occupancy"]) >= 1


def test_movie_list_supports_server_side_sort() -> None:
    tag = uuid.uuid4().hex[:8]
    with SessionLocal() as db:
        db.add_all(
            [
                Movie(title=f"{tag} Bravo", duration_minutes=150, status="now_showing"),
                Movie(title=f"{tag} Alpha", duration_minutes=90, status="now_showing"),
                Movie(title=f"{tag} Charlie", duration_minutes=120, status="now_showing"),
            ]
        )
        db.commit()

    def titles(sort: str | None) -> list[str]:
        params = {"q": tag, "page_size": 10}
        if sort:
            params["sort"] = sort
        response = client.get("/api/v1/movies", params=params)
        assert response.status_code == 200
        return [item["title"].removeprefix(f"{tag} ") for item in response.json()["items"]]

    with TestClient(app) as client:
        assert titles(None) == ["Alpha", "Bravo", "Charlie"]
        assert titles("-title") == ["Charlie", "Bravo", "Alpha"]
        assert titles("duration") == ["Alpha", "Charlie", "Bravo"]
        assert titles("-duration") == ["Bravo", "Charlie", "Alpha"]
        assert client.get("/api/v1/movies", params={"sort": "bogus"}).status_code == 422


def test_movie_out_includes_backdrop_release_date_and_score() -> None:
    tag = uuid.uuid4().hex[:8]
    with SessionLocal() as db:
        db.add(
            Movie(
                title=f"{tag} Hero",
                duration_minutes=120,
                status="coming_soon",
                backdrop_url="https://image.tmdb.org/t/p/w1280/b.jpg",
                release_date=datetime(2026, 10, 24).date(),
                vote_average=7.5,
            )
        )
        db.commit()

    with TestClient(app) as client:
        item = client.get("/api/v1/movies", params={"q": tag}).json()["items"][0]
    assert item["backdrop_url"] == "https://image.tmdb.org/t/p/w1280/b.jpg"
    assert item["release_date"] == "2026-10-24"
    assert item["vote_average"] == 7.5


def test_voucher_preview_returns_discount_or_422() -> None:
    email = f"voucher-{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongPassword123"
    code = f"PCT{uuid.uuid4().hex[:6].upper()}"
    with SessionLocal() as db:
        db.add(
            Voucher(
                code=code,
                voucher_type="percent",
                value=Decimal("10"),
                min_order=Decimal("100000"),
                max_discount=Decimal("30000"),
                status="active",
            )
        )
        db.commit()

    with TestClient(app) as client:
        assert client.post("/api/v1/vouchers/preview", json={"code": code, "subtotal": "200000"}).status_code == 401

        client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Voucher Customer",
                "email": email,
                "phone": "+84987650000",
                "password": password,
                "password_confirmation": password,
            },
        )
        token = client.post("/api/v1/auth/login", json={"email": email, "password": password}).json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        ok = client.post("/api/v1/vouchers/preview", json={"code": code.lower(), "subtotal": "200000"}, headers=headers)
        assert ok.status_code == 200
        assert ok.json()["code"] == code
        assert Decimal(ok.json()["discount"]) == Decimal("20000")

        capped = client.post("/api/v1/vouchers/preview", json={"code": code, "subtotal": "900000"}, headers=headers)
        assert Decimal(capped.json()["discount"]) == Decimal("30000")

        below_min = client.post("/api/v1/vouchers/preview", json={"code": code, "subtotal": "50000"}, headers=headers)
        assert below_min.status_code == 422

        unknown = client.post("/api/v1/vouchers/preview", json={"code": "NOPE", "subtotal": "200000"}, headers=headers)
        assert unknown.status_code == 422


def test_admin_dashboard_showtime_duration_and_batched_orders() -> None:
    tag = uuid.uuid4().hex[:8]
    admin_email = f"dash-admin-{tag}@example.com"
    cust_email = f"dash-cust-{tag}@example.com"
    password = "StrongPassword123"
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        admin = User(
            full_name="Dash Admin",
            email=admin_email,
            phone="+84900001111",
            password_hash=hash_password(password),
            role="admin",
            status="active",
        )
        cust = User(
            full_name="Dash Customer",
            email=cust_email,
            phone="+84900002222",
            password_hash=hash_password(password),
            role="customer",
            status="active",
        )
        cinema = Cinema(name=f"Dash Cinema {tag}", address="123 Test St", status="active")
        movie = Movie(title=f"Dash Movie {tag}", duration_minutes=145, status="now_showing")
        food = FoodItem(name=f"Popcorn {tag}", category="snack", price=Decimal("55000"), stock=10, status="active")
        db.add_all([admin, cust, cinema, movie, food])
        db.flush()

        hall = Hall(cinema_id=cinema.id, name="Hall D1", hall_type="2D", rows_count=1, columns_count=4, status="active")
        db.add(hall)
        db.flush()

        seats = [
            Seat(hall_id=hall.id, row_label="A", seat_number=i, seat_type="standard", price_modifier=Decimal("0"), status="active")
            for i in range(1, 5)
        ]
        db.add_all(seats)
        db.flush()

        booked_start = now + timedelta(hours=3)
        booked_st = Showtime(
            movie_id=movie.id,
            hall_id=hall.id,
            start_at=booked_start,
            end_at=booked_start + timedelta(minutes=160),
            base_price=Decimal("100000"),
            status="scheduled",
        )
        db.add(booked_st)
        db.flush()

        # Add 18 later empty showtimes to verify booked showtime is prioritized in dashboard occupancy
        empty_st_id = ""
        empty_start = now + timedelta(days=2)
        for idx in range(18):
            st_start = now + timedelta(days=2 + idx)
            empty_st = Showtime(
                movie_id=movie.id,
                hall_id=hall.id,
                start_at=st_start,
                end_at=st_start + timedelta(minutes=160),
                base_price=Decimal("100000"),
                status="scheduled",
            )
            db.add(empty_st)
            if idx == 0:
                db.flush()
                empty_st_id = str(empty_st.id)
                empty_start = st_start

        order = Order(
            order_code=f"DSH{tag[:5].upper()}",
            user_id=cust.id,
            showtime_id=booked_st.id,
            subtotal=Decimal("200000"),
            discount=Decimal("0"),
            total=Decimal("200000"),
            payment_status="paid",
            order_status="confirmed",
        )
        db.add(order)
        db.flush()

        db.add_all(
            [
                OrderItem(order_id=order.id, item_type="food", ref_id=food.id, quantity=1, unit_price=Decimal("55000"), amount=Decimal("55000")),
                Ticket(order_id=order.id, showtime_id=booked_st.id, seat_id=seats[0].id, ticket_code=f"TD1{tag[:5].upper()}", status="issued"),
                Ticket(order_id=order.id, showtime_id=booked_st.id, seat_id=seats[1].id, ticket_code=f"TD2{tag[:5].upper()}", status="expired"),
            ]
        )
        db.commit()

        booked_st_id = str(booked_st.id)
        movie_id = str(movie.id)
        hall_id = str(hall.id)
        cinema_id = str(cinema.id)
        order_code = order.order_code

    with TestClient(app) as client:
        token = client.post("/api/v1/auth/login", json={"email": admin_email, "password": password}).json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Task 1: YYYY-MM-DD date filters accepted, expired ticket counted, booked showtime first
        today_str = now.date().isoformat()
        dash_res = client.get(
            "/api/v1/admin/dashboard",
            params={"date_from": today_str, "date_to": today_str, "movie_id": movie_id, "cinema_id": cinema_id},
            headers=headers,
        )
        assert dash_res.status_code == 200
        dash = dash_res.json()
        assert dash["tickets_sold"] == 2
        assert dash["showtime_occupancy"][0]["showtime_id"] == booked_st_id
        assert dash["showtime_occupancy"][0]["tickets_sold"] == 2
        assert Decimal(str(dash["showtime_occupancy"][0]["occupancy_rate"])) == Decimal("50")

        # Task 3: Create and update showtime reject duration shorter than movie duration (145m)
        bad_start = now + timedelta(days=30)
        create_short = client.post(
            "/api/v1/admin/showtimes",
            headers=headers,
            json={
                "movie_id": movie_id,
                "hall_id": hall_id,
                "start_at": bad_start.isoformat(),
                "end_at": (bad_start + timedelta(minutes=120)).isoformat(),
                "base_price": 100000,
            },
        )
        assert create_short.status_code == 422

        patch_booked = client.patch(
            f"/api/v1/admin/showtimes/{booked_st_id}",
            headers=headers,
            json={"end_at": (booked_start + timedelta(minutes=100)).isoformat()},
        )
        assert patch_booked.status_code == 409

        patch_short = client.patch(
            f"/api/v1/admin/showtimes/{empty_st_id}",
            headers=headers,
            json={"end_at": (empty_start + timedelta(minutes=100)).isoformat()},
        )
        assert patch_short.status_code == 422

        # Task 5: Batched GET /admin/orders returns full enriched details
        orders_res = client.get("/api/v1/admin/orders", params={"q": order_code}, headers=headers)
        assert orders_res.status_code == 200
        rows = orders_res.json()
        assert len(rows) == 1
        assert rows[0]["movie_title"] == f"Dash Movie {tag}"
        assert rows[0]["cinema_name"] == f"Dash Cinema {tag}"
        assert rows[0]["hall_name"] == "Hall D1"
        assert rows[0]["user_email"] == cust_email
        assert rows[0]["seat_labels"] == ["A1", "A2"]
        assert rows[0]["items"][0]["item_name"] == f"Popcorn {tag}"


def test_profile_update_validates_phone_and_short_wrong_current_password() -> None:
    email = f"profile-val-{uuid.uuid4().hex[:8]}@example.com"
    with TestClient(app) as client:
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Profile Validation User",
                "email": email,
                "phone": "0901112222",
                "password": "Password123",
                "password_confirmation": "Password123",
            },
        )
        assert reg.status_code == 201

        login = client.post("/api/v1/auth/login", json={"email": email, "password": "Password123"})
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        # Malformed phones are rejected with 422
        bad_phone_chars = client.patch(
            "/api/v1/auth/me", headers=headers, json={"phone": "abc@@@123"}
        )
        assert bad_phone_chars.status_code == 422

        bad_phone_short = client.patch("/api/v1/auth/me", headers=headers, json={"phone": "123"})
        assert bad_phone_short.status_code == 422

        # Valid phone succeeds
        ok_phone = client.patch("/api/v1/auth/me", headers=headers, json={"phone": "0909888777"})
        assert ok_phone.status_code == 200
        assert ok_phone.json()["phone"] == "0909888777"

        # Empty phone clears to None
        clear_phone = client.patch("/api/v1/auth/me", headers=headers, json={"phone": ""})
        assert clear_phone.status_code == 200
        assert clear_phone.json()["phone"] is None

        # Short wrong current password returns 400 (not Pydantic 422)
        wrong_short_pw = client.patch(
            "/api/v1/auth/me",
            headers=headers,
            json={
                "current_password": "wrong",
                "new_password": "NewPassword123",
                "new_password_confirmation": "NewPassword123",
            },
        )
        assert wrong_short_pw.status_code == 400
        assert wrong_short_pw.json()["detail"] == "Current password is incorrect"
