import uuid
from datetime import date, datetime, time, timezone
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.dependencies import AdminUser, DbSession
from app.models import (
    AuthSession,
    Cinema,
    FoodItem,
    Hall,
    Movie,
    Order,
    Seat,
    SeatHold,
    Showtime,
    Ticket,
    User,
    Voucher,
)
from app.routers.orders import _batch_admin_order_responses
from app.routers.seats import seat_socket_manager
from app.schemas import (
    AdminCinemaCreate,
    AdminCinemaUpdate,
    AdminCinemaWithHallsOut,
    AdminFoodCreate,
    AdminFoodOut,
    AdminFoodUpdate,
    AdminHallCreate,
    AdminHallOut,
    AdminHallStatusUpdate,
    AdminHallUpdate,
    AdminMovieCreate,
    AdminMovieUpdate,
    AdminOrderOut,
    AdminSeatLayoutCreate,
    AdminSeatOut,
    AdminSeatStatusUpdate,
    AdminSeatUpdate,
    AdminShowtimeCreate,
    AdminShowtimeOut,
    AdminShowtimeUpdate,
    AdminUserUpdate,
    AdminVoucherCreate,
    AdminVoucherUpdate,
    CinemaOut,
    DashboardOut,
    FoodOut,
    MovieOut,
    PublicVoucherOut,
    ShowtimeOccupancyPoint,
    TopMoviePoint,
    UserPublic,
)

router = APIRouter(prefix="/admin", tags=["Administration"])


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _seat_row_number(row_label: str) -> int | None:
    if not row_label or not row_label.isascii() or not row_label.isalpha():
        return None
    row_number = 0
    for character in row_label.upper():
        row_number = row_number * 26 + ord(character) - ord("A") + 1
    return row_number


def _seat_has_active_booking(db: Session, seat_id: uuid.UUID) -> bool:
    active_hold = db.scalar(
        select(SeatHold.id)
        .where(
            SeatHold.seat_id == seat_id,
            SeatHold.released_at.is_(None),
            SeatHold.expires_at > datetime.now(timezone.utc),
        )
        .limit(1)
    )
    issued_ticket = db.scalar(
        select(Ticket.id)
        .where(
            Ticket.seat_id == seat_id,
            Ticket.status.in_(("issued", "checked_in")),
        )
        .limit(1)
    )
    return active_hold is not None or issued_ticket is not None


@router.get("/movies", response_model=dict)
def admin_list_movies(
    user: AdminUser,
    db: DbSession,
    q: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
) -> dict:
    del user
    query = select(Movie)
    if q:
        query = query.where(Movie.title.ilike(f"%{q.strip()}%"))
    if status_filter:
        query = query.where(Movie.status == status_filter)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    movies = db.scalars(
        query.order_by(Movie.created_at.desc(), Movie.title)
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return {
        "items": [MovieOut.model_validate(movie).model_dump(mode="json") for movie in movies],
        "page": page,
        "page_size": page_size,
        "total": total,
    }


@router.post("/movies", response_model=MovieOut, status_code=status.HTTP_201_CREATED)
def create_movie(payload: AdminMovieCreate, user: AdminUser, db: DbSession) -> Movie:
    del user
    movie = Movie(**payload.model_dump())
    db.add(movie)
    db.commit()
    db.refresh(movie)
    return movie


@router.patch("/movies/{movie_id}", response_model=MovieOut)
def update_movie(
    movie_id: uuid.UUID,
    payload: AdminMovieUpdate,
    user: AdminUser,
    db: DbSession,
) -> Movie:
    del user
    movie = db.scalar(select(Movie).where(Movie.id == movie_id).with_for_update())
    if movie is None:
        raise HTTPException(status_code=404, detail="Movie not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(movie, field, value)
    db.commit()
    db.refresh(movie)
    return movie


@router.delete("/movies/{movie_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_movie(movie_id: uuid.UUID, user: AdminUser, db: DbSession) -> None:
    del user
    movie = db.scalar(select(Movie).where(Movie.id == movie_id).with_for_update())
    if movie is None:
        raise HTTPException(status_code=404, detail="Movie not found")
    movie.status = "inactive"
    db.commit()


@router.get("/cinemas", response_model=list[AdminCinemaWithHallsOut])
def admin_list_cinemas(user: AdminUser, db: DbSession) -> list[AdminCinemaWithHallsOut]:
    del user
    cinemas = db.scalars(select(Cinema).order_by(Cinema.name)).all()
    halls = db.scalars(select(Hall).order_by(Hall.name)).all()
    halls_by_cinema: dict[uuid.UUID, list[AdminHallOut]] = {}
    for hall in halls:
        halls_by_cinema.setdefault(hall.cinema_id, []).append(AdminHallOut.model_validate(hall))
    return [
        AdminCinemaWithHallsOut(
            id=c.id,
            name=c.name,
            address=c.address,
            status=c.status,
            halls=halls_by_cinema.get(c.id, []),
        )
        for c in cinemas
    ]


@router.post("/cinemas", response_model=CinemaOut, status_code=status.HTTP_201_CREATED)
def create_cinema(payload: AdminCinemaCreate, user: AdminUser, db: DbSession) -> Cinema:
    del user
    cinema = Cinema(name=payload.name, address=payload.address)
    db.add(cinema)
    db.commit()
    db.refresh(cinema)
    return cinema


@router.patch("/cinemas/{cinema_id}")
def update_cinema(
    cinema_id: uuid.UUID,
    payload: AdminCinemaUpdate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    cinema = db.scalar(select(Cinema).where(Cinema.id == cinema_id).with_for_update())
    if cinema is None:
        raise HTTPException(status_code=404, detail="Cinema not found")
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("status") == "inactive":
        upcoming = db.scalar(
            select(Showtime.id)
            .join(Hall, Showtime.hall_id == Hall.id)
            .where(
                Hall.cinema_id == cinema.id,
                Showtime.status == "scheduled",
                Showtime.start_at > datetime.now(timezone.utc),
            )
            .limit(1)
        )
        if upcoming is not None:
            raise HTTPException(status_code=409, detail="Cancel upcoming showtimes before deactivating this cinema")
    for field, value in updates.items():
        setattr(cinema, field, value)
    db.commit()
    return {"id": cinema.id, "name": cinema.name, "address": cinema.address, "status": cinema.status}


@router.post("/halls", status_code=status.HTTP_201_CREATED)
def create_hall(payload: AdminHallCreate, user: AdminUser, db: DbSession) -> dict[str, object]:
    del user
    cinema = db.scalar(select(Cinema).where(Cinema.id == payload.cinema_id).with_for_update())
    if cinema is None or cinema.status != "active":
        raise HTTPException(status_code=404, detail="Active cinema not found")
    hall = Hall(**payload.model_dump())
    db.add(hall)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A hall with this name already exists in the cinema") from None
    db.refresh(hall)
    return {
        "id": hall.id,
        "cinema_id": hall.cinema_id,
        "name": hall.name,
        "hall_type": hall.hall_type,
        "rows_count": hall.rows_count,
        "columns_count": hall.columns_count,
        "status": hall.status,
    }


@router.patch("/halls/{hall_id}", response_model=AdminHallOut)
def update_hall(
    hall_id: uuid.UUID,
    payload: AdminHallUpdate,
    user: AdminUser,
    db: DbSession,
) -> Hall:
    del user
    hall = db.scalar(select(Hall).where(Hall.id == hall_id).with_for_update())
    if hall is None:
        raise HTTPException(status_code=404, detail="Hall not found")
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=422, detail="At least one hall field must be provided")

    rows_count = updates.get("rows_count", hall.rows_count)
    columns_count = updates.get("columns_count", hall.columns_count)
    if rows_count < hall.rows_count or columns_count < hall.columns_count:
        seats = db.scalars(
            select(Seat).where(Seat.hall_id == hall.id).with_for_update()
        ).all()
        out_of_bounds = [
            seat
            for seat in seats
            if (_seat_row_number(seat.row_label) or rows_count + 1) > rows_count
            or seat.seat_number > columns_count
        ]
        for seat in out_of_bounds:
            if seat.status == "active" and _seat_has_active_booking(db, seat.id):
                raise HTTPException(
                    status_code=409,
                    detail="Cannot shrink the hall layout while an affected seat has an active hold or ticket",
                )
            seat.status = "inactive"

    for field, value in updates.items():
        setattr(hall, field, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A hall with this name already exists in the cinema") from None
    db.refresh(hall)
    return hall


@router.patch("/halls/{hall_id}/status")
def update_hall_status(
    hall_id: uuid.UUID,
    payload: AdminHallStatusUpdate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    hall = db.scalar(select(Hall).where(Hall.id == hall_id).with_for_update())
    if hall is None:
        raise HTTPException(status_code=404, detail="Hall not found")
    if payload.status == "inactive":
        upcoming = db.scalar(
            select(Showtime.id).where(
                Showtime.hall_id == hall.id,
                Showtime.status == "scheduled",
                Showtime.start_at > datetime.now(timezone.utc),
            ).limit(1)
        )
        if upcoming is not None:
            raise HTTPException(status_code=409, detail="Cancel upcoming showtimes before deactivating this hall")
    hall.status = payload.status
    db.commit()
    return {"id": hall.id, "status": hall.status}


@router.get("/halls/{hall_id}/seats", response_model=list[AdminSeatOut])
def admin_list_hall_seats(hall_id: uuid.UUID, user: AdminUser, db: DbSession) -> list[Seat]:
    del user
    hall = db.get(Hall, hall_id)
    if hall is None:
        raise HTTPException(status_code=404, detail="Hall not found")
    return list(
        db.scalars(
            select(Seat).where(Seat.hall_id == hall_id).order_by(Seat.row_label, Seat.seat_number)
        ).all()
    )


@router.put("/halls/{hall_id}/seats", status_code=status.HTTP_201_CREATED)
def create_seat_layout(
    hall_id: uuid.UUID,
    payload: AdminSeatLayoutCreate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    hall = db.scalar(select(Hall).where(Hall.id == hall_id).with_for_update())
    if hall is None or hall.status != "active":
        raise HTTPException(status_code=404, detail="Active hall not found")
    rows_count = payload.rows_count or hall.rows_count
    columns_count = payload.columns_count or hall.columns_count
    if any(
        seat.seat_number > columns_count
        or (_seat_row_number(seat.row_label) or rows_count + 1) > rows_count
        for seat in payload.seats
    ):
        raise HTTPException(status_code=422, detail="Seat number exceeds the hall column count")

    existing_seats = db.scalars(
        select(Seat).where(Seat.hall_id == hall.id).with_for_update()
    ).all()
    if not existing_seats and not payload.seats:
        raise HTTPException(status_code=422, detail="A new seat layout must contain at least one seat")
    existing_by_position = {
        (seat.row_label, seat.seat_number): seat for seat in existing_seats
    }
    requested_by_position = {
        (seat.row_label, seat.seat_number): seat for seat in payload.seats
    }
    created_seats = 0
    updated_seats = 0
    deactivated_seats = 0

    for key, seat in existing_by_position.items():
        requested = requested_by_position.get(key)
        if requested is None:
            if seat.status != "inactive":
                if _seat_has_active_booking(db, seat.id):
                    raise HTTPException(
                        status_code=409,
                        detail=f"Cannot remove seat {seat.row_label}{seat.seat_number} while it has an active hold or ticket",
                    )
                seat.status = "inactive"
                deactivated_seats += 1
            continue

        updates = requested.model_dump()
        if any(getattr(seat, field) != value for field, value in updates.items()):
            if _seat_has_active_booking(db, seat.id):
                raise HTTPException(
                    status_code=409,
                    detail=f"Cannot modify seat {seat.row_label}{seat.seat_number} while it has an active hold or ticket",
                )
            for field, value in updates.items():
                setattr(seat, field, value)
            updated_seats += 1

    for key, requested in requested_by_position.items():
        if key in existing_by_position:
            continue
        db.add(Seat(hall_id=hall.id, **requested.model_dump()))
        created_seats += 1

    hall.rows_count = rows_count
    hall.columns_count = columns_count
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Seat layout conflicts with an existing seat") from None
    return {
        "hall_id": hall.id,
        "created_seats": created_seats,
        "updated_seats": updated_seats,
        "deactivated_seats": deactivated_seats,
    }


@router.patch("/seats/{seat_id}", response_model=AdminSeatOut)
def update_seat(
    seat_id: uuid.UUID,
    payload: AdminSeatUpdate,
    user: AdminUser,
    db: DbSession,
) -> Seat:
    del user
    seat = db.scalar(select(Seat).where(Seat.id == seat_id).with_for_update())
    if seat is None:
        raise HTTPException(status_code=404, detail="Seat not found")
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=422, detail="At least one seat field must be provided")
    if _seat_has_active_booking(db, seat.id):
        raise HTTPException(
            status_code=409,
            detail="Cannot modify or deactivate a seat with an active hold or ticket",
        )
    for field, value in updates.items():
        setattr(seat, field, value)
    db.commit()
    db.refresh(seat)
    return seat


@router.patch("/seats/{seat_id}/status")
def update_seat_status(
    seat_id: uuid.UUID,
    payload: AdminSeatStatusUpdate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    seat = db.scalar(select(Seat).where(Seat.id == seat_id).with_for_update())
    if seat is None:
        raise HTTPException(status_code=404, detail="Seat not found")
    if payload.status == "inactive" and _seat_has_active_booking(db, seat.id):
        raise HTTPException(status_code=409, detail="Cannot deactivate a seat with an active hold or ticket")
    seat.status = payload.status
    db.commit()
    return {"id": seat.id, "status": seat.status}


def _build_admin_showtime_out(db: Session, showtime: Showtime) -> AdminShowtimeOut:
    movie = db.get(Movie, showtime.movie_id)
    hall = db.get(Hall, showtime.hall_id)
    cinema = db.get(Cinema, hall.cinema_id) if hall else None
    capacity = (
        db.scalar(
            select(func.count(Seat.id)).where(
                Seat.hall_id == showtime.hall_id, Seat.status == "active"
            )
        )
        or 0
    )
    sold = (
        db.scalar(
            select(func.count(func.distinct(Ticket.seat_id))).where(
                Ticket.showtime_id == showtime.id,
                Ticket.status.in_(("issued", "checked_in", "expired")),
            )
        )
        or 0
    )
    return AdminShowtimeOut(
        id=showtime.id,
        movie_id=showtime.movie_id,
        movie_title=movie.title if movie else "",
        cinema_id=cinema.id if cinema else uuid.UUID(int=0),
        cinema_name=cinema.name if cinema else "",
        hall_id=showtime.hall_id,
        hall_name=hall.name if hall else "",
        start_at=showtime.start_at,
        end_at=showtime.end_at,
        base_price=showtime.base_price,
        language=showtime.language,
        status=showtime.status,
        sold_seats=int(sold),
        capacity=int(capacity),
    )


@router.get("/showtimes", response_model=list[AdminShowtimeOut])
def admin_list_showtimes(
    user: AdminUser,
    db: DbSession,
    movie_id: uuid.UUID | None = None,
    cinema_id: uuid.UUID | None = None,
    hall_id: uuid.UUID | None = None,
    status_filter: str | None = Query(default=None, alias="status"),
) -> list[AdminShowtimeOut]:
    del user
    seat_counts = (
        select(Seat.hall_id, func.count(Seat.id).label("capacity"))
        .where(Seat.status == "active")
        .group_by(Seat.hall_id)
        .subquery()
    )
    sold_counts = (
        select(
            Ticket.showtime_id,
            func.count(func.distinct(Ticket.seat_id)).label("sold"),
        )
        .where(Ticket.status.in_(("issued", "checked_in", "expired")))
        .group_by(Ticket.showtime_id)
        .subquery()
    )
    query = (
        select(
            Showtime,
            Movie,
            Hall,
            Cinema,
            func.coalesce(seat_counts.c.capacity, 0),
            func.coalesce(sold_counts.c.sold, 0),
        )
        .join(Hall, Showtime.hall_id == Hall.id)
        .join(Cinema, Hall.cinema_id == Cinema.id)
        .join(Movie, Showtime.movie_id == Movie.id)
        .outerjoin(seat_counts, seat_counts.c.hall_id == Hall.id)
        .outerjoin(sold_counts, sold_counts.c.showtime_id == Showtime.id)
    )
    if movie_id:
        query = query.where(Showtime.movie_id == movie_id)
    if cinema_id:
        query = query.where(Hall.cinema_id == cinema_id)
    if hall_id:
        query = query.where(Showtime.hall_id == hall_id)
    if status_filter:
        query = query.where(Showtime.status == status_filter)
    rows = db.execute(query.order_by(Showtime.start_at.desc()).limit(200)).all()
    return [
        AdminShowtimeOut(
            id=st.id,
            movie_id=mv.id,
            movie_title=mv.title,
            cinema_id=cn.id,
            cinema_name=cn.name,
            hall_id=hl.id,
            hall_name=hl.name,
            start_at=st.start_at,
            end_at=st.end_at,
            base_price=st.base_price,
            language=st.language,
            status=st.status,
            sold_seats=int(sold),
            capacity=int(cap),
        )
        for st, mv, hl, cn, cap, sold in rows
    ]


@router.patch("/showtimes/{showtime_id}", response_model=AdminShowtimeOut)
def update_showtime(
    showtime_id: uuid.UUID,
    payload: AdminShowtimeUpdate,
    user: AdminUser,
    db: DbSession,
) -> AdminShowtimeOut:
    del user
    showtime = db.scalar(select(Showtime).where(Showtime.id == showtime_id).with_for_update())
    if showtime is None:
        raise HTTPException(status_code=404, detail="Showtime not found")
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=422, detail="At least one field must be provided")

    has_tickets_or_orders = (
        db.scalar(select(Ticket.id).where(Ticket.showtime_id == showtime.id).limit(1)) is not None
        or db.scalar(select(Order.id).where(Order.showtime_id == showtime.id).limit(1)) is not None
    )
    if has_tickets_or_orders and any(k in updates for k in ("hall_id", "start_at", "end_at", "movie_id")):
        raise HTTPException(
            status_code=409,
            detail="Cannot change movie, hall, or schedule of a showtime that already has bookings",
        )

    new_movie_id = updates.get("movie_id", showtime.movie_id)
    new_hall_id = updates.get("hall_id", showtime.hall_id)
    new_start = _as_utc(updates.get("start_at", showtime.start_at))
    new_end = _as_utc(updates.get("end_at", showtime.end_at))
    new_status = updates.get("status", showtime.status)

    if new_end <= new_start:
        raise HTTPException(status_code=422, detail="Showtime end must be after start")

    mv = db.get(Movie, new_movie_id)
    if "movie_id" in updates and (mv is None or mv.status == "inactive"):
        raise HTTPException(status_code=404, detail="Active movie not found")
    if mv is not None and any(k in updates for k in ("movie_id", "start_at", "end_at")):
        actual_minutes = (new_end - new_start).total_seconds() / 60
        if actual_minutes < mv.duration_minutes:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Showtime duration ({int(actual_minutes)} min) must be at least "
                    f"the movie duration ({mv.duration_minutes} min)"
                ),
            )
    if "hall_id" in updates:
        hl = db.get(Hall, new_hall_id)
        if hl is None or hl.status != "active":
            raise HTTPException(status_code=404, detail="Active hall not found")
        if db.scalar(select(Seat.id).where(Seat.hall_id == hl.id).limit(1)) is None:
            raise HTTPException(status_code=409, detail="Create the hall seat layout before scheduling")

    if new_status == "scheduled":
        overlap = db.scalar(
            select(Showtime.id)
            .where(
                Showtime.id != showtime.id,
                Showtime.hall_id == new_hall_id,
                Showtime.status == "scheduled",
                Showtime.start_at < new_end,
                Showtime.end_at > new_start,
            )
            .limit(1)
        )
        if overlap is not None:
            raise HTTPException(status_code=409, detail="Showtime overlaps an existing screening in this hall")

    for field, value in updates.items():
        setattr(showtime, field, value)
    db.commit()
    db.refresh(showtime)
    return _build_admin_showtime_out(db, showtime)


@router.post("/showtimes", status_code=status.HTTP_201_CREATED)
def create_showtime(
    payload: AdminShowtimeCreate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    hall = db.scalar(select(Hall).where(Hall.id == payload.hall_id).with_for_update())
    movie = db.scalar(select(Movie).where(Movie.id == payload.movie_id).with_for_update())
    cinema = db.scalar(
        select(Cinema).where(Cinema.id == hall.cinema_id).with_for_update()
    ) if hall is not None else None
    if (
        hall is None
        or hall.status != "active"
        or cinema is None
        or cinema.status != "active"
        or movie is None
        or movie.status == "inactive"
    ):
        raise HTTPException(status_code=404, detail="Active movie and hall are required")
    if payload.start_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="Showtime must be scheduled in the future")
    actual_minutes = (payload.end_at - payload.start_at).total_seconds() / 60
    if actual_minutes < movie.duration_minutes:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Showtime duration ({int(actual_minutes)} min) must be at least "
                f"the movie duration ({movie.duration_minutes} min)"
            ),
        )
    if db.scalar(select(Seat.id).where(Seat.hall_id == hall.id).limit(1)) is None:
        raise HTTPException(status_code=409, detail="Create the hall seat layout before scheduling a showtime")
    overlap = db.scalar(
        select(Showtime.id).where(
            Showtime.hall_id == hall.id,
            Showtime.status == "scheduled",
            Showtime.start_at < payload.end_at,
            Showtime.end_at > payload.start_at,
        ).limit(1)
    )
    if overlap is not None:
        raise HTTPException(status_code=409, detail="Showtime overlaps an existing screening in this hall")
    showtime = Showtime(**payload.model_dump())
    db.add(showtime)
    db.commit()
    db.refresh(showtime)
    return {
        "id": showtime.id,
        "movie_id": showtime.movie_id,
        "hall_id": showtime.hall_id,
        "start_at": showtime.start_at,
        "end_at": showtime.end_at,
        "base_price": showtime.base_price,
        "language": showtime.language,
        "status": showtime.status,
    }


@router.patch("/showtimes/{showtime_id}/cancel", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_showtime(showtime_id: uuid.UUID, user: AdminUser, db: DbSession) -> None:
    del user
    showtime = db.scalar(select(Showtime).where(Showtime.id == showtime_id).with_for_update())
    if showtime is None:
        raise HTTPException(status_code=404, detail="Showtime not found")
    if db.scalar(
        select(Ticket.id)
        .where(Ticket.showtime_id == showtime.id, Ticket.status.in_(("issued", "checked_in")))
        .limit(1)
    ):
        raise HTTPException(status_code=409, detail="Cannot cancel a showtime with issued tickets")
    showtime.status = "cancelled"
    now = datetime.now(timezone.utc)
    released_seats = db.scalars(
        select(SeatHold.seat_id).where(
            SeatHold.showtime_id == showtime.id,
            SeatHold.released_at.is_(None),
        )
    ).all()
    db.execute(
        update(SeatHold)
        .where(SeatHold.showtime_id == showtime.id, SeatHold.released_at.is_(None))
        .values(released_at=now)
    )
    db.commit()
    await seat_socket_manager.publish(showtime.id, released_seats)


@router.get("/food", response_model=list[AdminFoodOut])
def admin_list_food(user: AdminUser, db: DbSession) -> list[FoodItem]:
    del user
    return list(db.scalars(select(FoodItem).order_by(FoodItem.category, FoodItem.name)).all())


@router.post("/food", response_model=FoodOut, status_code=status.HTTP_201_CREATED)
def create_food(payload: AdminFoodCreate, user: AdminUser, db: DbSession) -> FoodItem:
    del user
    food = FoodItem(**payload.model_dump())
    db.add(food)
    db.commit()
    db.refresh(food)
    return food


@router.patch("/food/{food_id}", response_model=FoodOut)
def update_food(
    food_id: uuid.UUID,
    payload: AdminFoodUpdate,
    user: AdminUser,
    db: DbSession,
) -> FoodItem:
    del user
    food = db.scalar(select(FoodItem).where(FoodItem.id == food_id).with_for_update())
    if food is None:
        raise HTTPException(status_code=404, detail="Food item not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(food, field, value)
    db.commit()
    db.refresh(food)
    return food


@router.get("/vouchers", response_model=list[PublicVoucherOut])
def admin_list_vouchers(user: AdminUser, db: DbSession) -> list[Voucher]:
    del user
    return list(db.scalars(select(Voucher).order_by(Voucher.code)).all())


@router.post("/vouchers", status_code=status.HTTP_201_CREATED)
def create_voucher(
    payload: AdminVoucherCreate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    voucher = Voucher(
        **{
            **payload.model_dump(),
            "code": payload.code.upper(),
        }
    )
    db.add(voucher)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Voucher code already exists") from None
    db.refresh(voucher)
    return {
        "id": voucher.id,
        "code": voucher.code,
        "voucher_type": voucher.voucher_type,
        "value": voucher.value,
        "min_order": voucher.min_order,
        "max_discount": voucher.max_discount,
        "usage_limit": voucher.usage_limit,
        "status": voucher.status,
    }


@router.patch("/vouchers/{voucher_id}")
def update_voucher(
    voucher_id: uuid.UUID,
    payload: AdminVoucherUpdate,
    user: AdminUser,
    db: DbSession,
) -> dict[str, object]:
    del user
    voucher = db.scalar(select(Voucher).where(Voucher.id == voucher_id).with_for_update())
    if voucher is None:
        raise HTTPException(status_code=404, detail="Voucher not found")
    updates = payload.model_dump(exclude_unset=True)
    updated_value = updates.get("value", voucher.value)
    if voucher.voucher_type == "percent" and updated_value > 100:
        raise HTTPException(status_code=422, detail="Percentage voucher value cannot exceed 100")
    starts_at = updates.get("starts_at", voucher.starts_at)
    ends_at = updates.get("ends_at", voucher.ends_at)
    if starts_at is not None and ends_at is not None and ends_at <= starts_at:
        raise HTTPException(status_code=422, detail="Voucher end must be after start")
    for field, value in updates.items():
        setattr(voucher, field, value)
    db.commit()
    return {
        "id": voucher.id,
        "code": voucher.code,
        "voucher_type": voucher.voucher_type,
        "value": voucher.value,
        "min_order": voucher.min_order,
        "max_discount": voucher.max_discount,
        "usage_limit": voucher.usage_limit,
        "status": voucher.status,
    }


@router.get("/users", response_model=list[UserPublic])
def list_users(
    user: AdminUser,
    db: DbSession,
    q: str | None = Query(default=None, max_length=120),
    role: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
) -> list[User]:
    del user
    query = select(User)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(or_(User.email.ilike(pattern), User.full_name.ilike(pattern)))
    if role:
        query = query.where(User.role == role)
    if status_filter:
        query = query.where(User.status == status_filter)
    return list(
        db.scalars(
            query.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        ).all()
    )


@router.patch("/users/{user_id}", response_model=UserPublic)
def update_user(
    user_id: uuid.UUID,
    payload: AdminUserUpdate,
    current_admin: AdminUser,
    db: DbSession,
) -> User:
    target = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=422, detail="At least one user field must be provided")
    if target.id == current_admin.id and (
        updates.get("role", target.role) != "admin" or updates.get("status", target.status) != "active"
    ):
        raise HTTPException(status_code=409, detail="Administrators cannot disable or demote themselves")
    for field, value in updates.items():
        setattr(target, field, value)
    if target.status != "active":
        db.execute(
            update(AuthSession)
            .where(AuthSession.user_id == target.id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=datetime.now(timezone.utc))
        )
    db.commit()
    db.refresh(target)
    return target


@router.get("/orders", response_model=list[AdminOrderOut])
def list_all_orders(
    user: AdminUser,
    db: DbSession,
    q: str | None = Query(default=None, max_length=120),
    order_status: str | None = Query(default=None),
    payment_status: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
) -> list[AdminOrderOut]:
    del user
    query = select(Order).outerjoin(User, Order.user_id == User.id)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(
            or_(
                Order.order_code.ilike(pattern),
                User.email.ilike(pattern),
                User.full_name.ilike(pattern),
            )
        )
    if order_status:
        query = query.where(Order.order_status == order_status)
    if payment_status:
        query = query.where(Order.payment_status == payment_status)
    orders = db.scalars(
        query.order_by(Order.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return _batch_admin_order_responses(db, list(orders))


@router.patch("/orders/{order_id}/cancel", status_code=status.HTTP_204_NO_CONTENT)
async def admin_cancel_order(order_id: uuid.UUID, user: AdminUser, db: DbSession) -> None:
    del user
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.payment_status == "paid":
        raise HTTPException(status_code=409, detail="Paid orders require a separate refund workflow")
    if order.order_status != "pending_payment":
        raise HTTPException(status_code=409, detail="Order is already closed")
    order.order_status = "cancelled"
    released_seats = db.scalars(select(SeatHold.seat_id).where(SeatHold.order_id == order.id)).all()
    db.execute(
        update(SeatHold)
        .where(SeatHold.order_id == order.id, SeatHold.released_at.is_(None))
        .values(released_at=datetime.now(timezone.utc))
    )
    db.commit()
    await seat_socket_manager.publish(order.showtime_id, released_seats)


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(
    user: AdminUser,
    db: DbSession,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    movie_id: uuid.UUID | None = None,
    cinema_id: uuid.UUID | None = None,
) -> DashboardOut:
    del user
    if date_from and date_to and date_to < date_from:
        raise HTTPException(status_code=422, detail="date_to must be on or after date_from")
    order_filters = [Order.payment_status == "paid"]
    showtime_filters = [Showtime.status.in_(("scheduled", "completed"))]
    if date_from:
        start = datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        order_filters.append(Order.created_at >= start)
        showtime_filters.append(Showtime.start_at >= start)
    if date_to:
        end = datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        order_filters.append(Order.created_at <= end)
        showtime_filters.append(Showtime.start_at <= end)
    if movie_id:
        order_filters.append(Showtime.movie_id == movie_id)
        showtime_filters.append(Showtime.movie_id == movie_id)
    if cinema_id:
        order_filters.append(Hall.cinema_id == cinema_id)
        showtime_filters.append(Hall.cinema_id == cinema_id)

    order_query = (
        select(Order.total.label("total"), Order.created_at.label("created_at"))
        .join(Showtime, Order.showtime_id == Showtime.id)
        .join(Hall, Showtime.hall_id == Hall.id)
        .where(*order_filters)
        .subquery()
    )
    filtered_showtimes = (
        select(Showtime.id.label("id"), Showtime.hall_id.label("hall_id"))
        .join(Hall, Showtime.hall_id == Hall.id)
        .where(*showtime_filters)
        .subquery()
    )
    totals = db.execute(
        select(
            func.coalesce(func.sum(order_query.c.total), Decimal("0")),
            func.count(order_query.c.total),
        )
    ).one()
    daily_revenue = db.execute(
        select(
            func.date(order_query.c.created_at),
            func.sum(order_query.c.total),
            func.count(order_query.c.total),
        )
        .group_by(func.date(order_query.c.created_at))
        .order_by(func.date(order_query.c.created_at))
    ).all()
    tickets_sold = db.scalar(
        select(func.count(Ticket.id))
        .join(Showtime, Ticket.showtime_id == Showtime.id)
        .join(filtered_showtimes, filtered_showtimes.c.id == Showtime.id)
        .where(
            Ticket.status.in_(("issued", "checked_in", "expired")),
        )
    ) or 0
    seat_capacities = (
        select(Seat.hall_id, func.count(Seat.id).label("capacity"))
        .where(Seat.status == "active")
        .group_by(Seat.hall_id)
        .subquery()
    )
    capacity = db.scalar(
        select(func.coalesce(func.sum(seat_capacities.c.capacity), 0))
        .select_from(filtered_showtimes)
        .outerjoin(seat_capacities, seat_capacities.c.hall_id == filtered_showtimes.c.hall_id)
    ) or 0

    top_movie_rows = db.execute(
        select(
            Movie.id,
            Movie.title,
            func.coalesce(func.sum(Order.total), Decimal("0")).label("rev"),
        )
        .join(Showtime, Order.showtime_id == Showtime.id)
        .join(Hall, Showtime.hall_id == Hall.id)
        .join(Movie, Showtime.movie_id == Movie.id)
        .where(*order_filters)
        .group_by(Movie.id, Movie.title)
        .order_by(func.sum(Order.total).desc())
        .limit(5)
    ).all()
    top_movie_ids = [row[0] for row in top_movie_rows]
    movie_ticket_counts: dict[uuid.UUID, int] = {}
    if top_movie_ids:
        ticket_count_rows = db.execute(
            select(Showtime.movie_id, func.count(Ticket.id))
            .join(Showtime, Ticket.showtime_id == Showtime.id)
            .join(filtered_showtimes, filtered_showtimes.c.id == Showtime.id)
            .where(
                Showtime.movie_id.in_(top_movie_ids),
                Ticket.status.in_(("issued", "checked_in", "expired")),
            )
            .group_by(Showtime.movie_id)
        ).all()
        movie_ticket_counts = {mid: int(cnt) for mid, cnt in ticket_count_rows}

    top_movies = [
        TopMoviePoint(
            movie_id=mid,
            movie_title=mtitle,
            revenue=rev,
            tickets_sold=movie_ticket_counts.get(mid, 0),
        )
        for mid, mtitle, rev in top_movie_rows
    ]

    showtime_sold_sq = (
        select(Ticket.showtime_id, func.count(Ticket.id).label("sold"))
        .where(Ticket.status.in_(("issued", "checked_in", "expired")))
        .group_by(Ticket.showtime_id)
        .subquery()
    )
    occ_rows = db.execute(
        select(
            Showtime.id,
            Movie.title,
            Cinema.name,
            Hall.name,
            Showtime.start_at,
            func.coalesce(showtime_sold_sq.c.sold, 0),
            func.coalesce(seat_capacities.c.capacity, 0),
        )
        .join(Hall, Showtime.hall_id == Hall.id)
        .join(Cinema, Hall.cinema_id == Cinema.id)
        .join(Movie, Showtime.movie_id == Movie.id)
        .outerjoin(showtime_sold_sq, showtime_sold_sq.c.showtime_id == Showtime.id)
        .outerjoin(seat_capacities, seat_capacities.c.hall_id == Hall.id)
        .where(*showtime_filters)
        .order_by(func.coalesce(showtime_sold_sq.c.sold, 0).desc(), Showtime.start_at.asc())
        .limit(50)
    ).all()
    showtime_occupancy = [
        ShowtimeOccupancyPoint(
            showtime_id=sid,
            movie_title=mtitle,
            cinema_name=cname,
            hall_name=hname,
            start_at=s_at,
            tickets_sold=int(sold_cnt),
            capacity=int(cap_cnt),
            occupancy_rate=(
                (Decimal(sold_cnt) * 100 / Decimal(cap_cnt)) if cap_cnt else Decimal("0")
            ),
        )
        for sid, mtitle, cname, hname, s_at, sold_cnt, cap_cnt in occ_rows
    ]

    return DashboardOut(
        revenue=totals[0],
        tickets_sold=tickets_sold,
        paid_orders=totals[1],
        occupancy_rate=(Decimal(tickets_sold) * 100 / Decimal(capacity)) if capacity else Decimal("0"),
        revenue_by_day=[
            {"date": str(day), "revenue": revenue, "paid_orders": order_count}
            for day, revenue, order_count in daily_revenue
        ],
        top_movies=top_movies,
        showtime_occupancy=showtime_occupancy,
    )
