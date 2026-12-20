from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.dependencies import CustomerUser, DbSession, StaffUser
from app.models import Cinema, Hall, Movie, Order, Seat, SeatHold, Showtime, Ticket
from app.schemas import CheckInOut, CheckInRequest, ShowtimeOut, TicketOut
from app.security import sign_ticket, verify_ticket_token

router = APIRouter(tags=["Tickets & Check-in"])


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _ticket_response(db: Session, ticket: Ticket) -> TicketOut:
    showtime = db.get(Showtime, ticket.showtime_id)
    order = db.get(Order, ticket.order_id)
    seat = db.get(Seat, ticket.seat_id)
    hall = db.get(Hall, seat.hall_id) if seat else None
    movie = db.get(Movie, showtime.movie_id) if showtime else None
    cinema = db.get(Cinema, hall.cinema_id) if hall else None
    if any(item is None for item in (showtime, order, seat, hall, movie, cinema)):
        raise HTTPException(status_code=500, detail="Ticket data is incomplete")
    if ticket.status == "issued" and _as_utc(showtime.end_at) <= datetime.now(timezone.utc):
        ticket.status = "expired"
        db.commit()
    return TicketOut(
        ticket_code=ticket.ticket_code,
        status=ticket.status,
        movie_title=movie.title,
        cinema_name=cinema.name,
        hall_name=hall.name,
        start_at=showtime.start_at,
        seat_label=f"{seat.row_label}{seat.seat_number}",
        seat_type=seat.seat_type,
        qr_token=sign_ticket(ticket.id),
        checked_in_at=ticket.checked_in_at,
        poster_url=movie.poster_url,
    )


@router.get("/tickets", response_model=list[TicketOut])
def list_my_tickets(
    user: CustomerUser,
    db: DbSession,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
) -> list[TicketOut]:
    tickets = db.scalars(
        select(Ticket)
        .join(Order, Ticket.order_id == Order.id)
        .where(Order.user_id == user.id, Order.payment_status == "paid")
        .order_by(Ticket.created_at.desc(), Ticket.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return [_ticket_response(db, ticket) for ticket in tickets]


@router.get("/tickets/{ticket_code}", response_model=TicketOut)
def get_my_ticket(ticket_code: str, user: CustomerUser, db: DbSession) -> TicketOut:
    ticket = db.scalar(
        select(Ticket)
        .join(Order, Ticket.order_id == Order.id)
        .where(Ticket.ticket_code == ticket_code, Order.user_id == user.id, Order.payment_status == "paid")
    )
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return _ticket_response(db, ticket)


@router.post("/staff/check-in", response_model=CheckInOut)
def check_in(payload: CheckInRequest, user: StaffUser, db: DbSession) -> CheckInOut:
    del user
    if payload.qr_token is not None:
        ticket_id = verify_ticket_token(payload.qr_token)
        if ticket_id is None:
            raise HTTPException(status_code=404, detail="Invalid ticket")
        ticket_filter = Ticket.id == ticket_id
    else:
        ticket_filter = Ticket.ticket_code == payload.ticket_code.strip().upper()
    ticket = db.scalar(select(Ticket).where(ticket_filter).with_for_update())
    if ticket is None:
        raise HTTPException(status_code=404, detail="Invalid ticket")
    order = db.get(Order, ticket.order_id)
    showtime = db.get(Showtime, ticket.showtime_id)
    seat = db.get(Seat, ticket.seat_id)
    hall = db.get(Hall, seat.hall_id) if seat else None
    movie = db.get(Movie, showtime.movie_id) if showtime else None
    cinema = db.get(Cinema, hall.cinema_id) if hall else None
    if any(item is None for item in (order, showtime, seat, hall, movie)):
        raise HTTPException(status_code=500, detail="Ticket data is incomplete")
    if payload.showtime_id is not None and payload.showtime_id != ticket.showtime_id:
        raise HTTPException(status_code=409, detail="Ticket is not valid for this showtime")
    if order.payment_status != "paid" or ticket.status in ("cancelled", "expired"):
        raise HTTPException(status_code=409, detail="Ticket is not valid")
    now = datetime.now(timezone.utc)
    if _as_utc(showtime.end_at) <= now:
        ticket.status = "expired"
        db.commit()
        raise HTTPException(status_code=410, detail="Ticket has expired")
    if ticket.status == "checked_in":
        return CheckInOut(
            result="already_used",
            ticket_code=ticket.ticket_code,
            movie_title=movie.title,
            showtime_start=showtime.start_at,
            seat_label=f"{seat.row_label}{seat.seat_number}",
            checked_in_at=ticket.checked_in_at or now,
            cinema_name=cinema.name if cinema else None,
            hall_name=hall.name,
            seat_type=seat.seat_type,
        )
    ticket.status = "checked_in"
    ticket.checked_in_at = now
    db.commit()
    return CheckInOut(
        result="checked_in",
        ticket_code=ticket.ticket_code,
        movie_title=movie.title,
        showtime_start=showtime.start_at,
        seat_label=f"{seat.row_label}{seat.seat_number}",
        checked_in_at=now,
        cinema_name=cinema.name if cinema else None,
        hall_name=hall.name,
        seat_type=seat.seat_type,
    )


@router.get("/staff/showtimes", response_model=list[ShowtimeOut])
def list_staff_showtimes(user: StaffUser, db: DbSession) -> list[ShowtimeOut]:
    del user
    now = datetime.now(timezone.utc)
    window_start = now - timedelta(hours=4)
    window_end = now + timedelta(days=7)
    seat_counts = (
        select(Seat.hall_id, func.count(Seat.id).label("capacity"))
        .where(Seat.status == "active")
        .group_by(Seat.hall_id)
        .subquery()
    )
    sold_counts = (
        select(Ticket.showtime_id, func.count(func.distinct(Ticket.seat_id)).label("sold"))
        .where(Ticket.status.in_(("issued", "checked_in")))
        .group_by(Ticket.showtime_id)
        .subquery()
    )
    held_counts = (
        select(SeatHold.showtime_id, func.count(func.distinct(SeatHold.seat_id)).label("held"))
        .where(SeatHold.released_at.is_(None), SeatHold.expires_at > now)
        .group_by(SeatHold.showtime_id)
        .subquery()
    )
    rows = db.execute(
        select(
            Showtime,
            Movie,
            Hall,
            Cinema,
            func.coalesce(seat_counts.c.capacity, 0),
            func.coalesce(sold_counts.c.sold, 0),
            func.coalesce(held_counts.c.held, 0),
        )
        .join(Hall, Showtime.hall_id == Hall.id)
        .join(Cinema, Hall.cinema_id == Cinema.id)
        .join(Movie, Showtime.movie_id == Movie.id)
        .outerjoin(seat_counts, seat_counts.c.hall_id == Hall.id)
        .outerjoin(sold_counts, sold_counts.c.showtime_id == Showtime.id)
        .outerjoin(held_counts, held_counts.c.showtime_id == Showtime.id)
        .where(
            Showtime.status == "scheduled",
            Showtime.end_at > now,
            Showtime.start_at >= window_start,
            Showtime.start_at <= window_end,
        )
        .order_by(Showtime.start_at)
        .limit(100)
    ).all()
    return [
        ShowtimeOut(
            id=showtime.id,
            movie_id=movie.id,
            movie_title=movie.title,
            cinema_id=cinema.id,
            cinema_name=cinema.name,
            hall_id=hall.id,
            hall_name=hall.name,
            start_at=showtime.start_at,
            end_at=showtime.end_at,
            language=showtime.language,
            base_price=showtime.base_price,
            available_seats=max(int(capacity) - int(sold) - int(held), 0),
        )
        for showtime, movie, hall, cinema, capacity, sold, held in rows
    ]
