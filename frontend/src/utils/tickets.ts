import { getCinemaDate } from './showtimes';

export interface TicketTiming {
  status: string;
  start_at: string;
}

/** A ticket is history once its showtime has started, or when it was used, cancelled or expired. */
export function isTicketHistory(ticket: TicketTiming, now: Date = new Date()): boolean {
  if (ticket.status !== 'issued') return true;
  return new Date(ticket.start_at).getTime() <= now.getTime();
}

const CINEMA_TZ = 'Asia/Ho_Chi_Minh';

function cinemaHour(instant: string): number {
  return Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: CINEMA_TZ,
      hour: '2-digit',
      hour12: false,
    }).format(new Date(instant))
  );
}

function partOfDay(hour: number): string {
  if (hour < 12) return 'sáng';
  if (hour < 18) return 'chiều';
  return 'tối';
}

/**
 * Short, friendly countdown for an upcoming showtime in cinema-local days:
 * "Chiếu tối nay", "Chiếu sáng mai", "Còn 3 ngày".
 */
export function describeUpcoming(startAt: string, now: Date = new Date()): string {
  const days = Math.round(
    (Date.parse(getCinemaDate(startAt)) - Date.parse(getCinemaDate(now))) / (24 * 60 * 60 * 1000)
  );
  const part = partOfDay(cinemaHour(startAt));
  if (days <= 0) return `Chiếu ${part} nay`;
  if (days === 1) return `Chiếu ${part} mai`;
  return `Còn ${days} ngày`;
}

/** Short code printed on the card for matching at the counter, e.g. "#TK2FD78C". */
export function shortTicketCode(code: string): string {
  return `#${code.slice(0, 8)}`;
}
