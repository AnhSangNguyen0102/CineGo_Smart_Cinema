import { describe, expect, it } from 'vitest';
import { describeUpcoming, isTicketHistory, shortTicketCode } from './tickets';

// 13/12/2026 15:00 in Vietnam
const now = new Date('2026-12-13T08:00:00Z');

describe('ticket helpers', () => {
  it('treats started, used, cancelled and expired tickets as history', () => {
    expect(isTicketHistory({ status: 'issued', start_at: '2026-12-14T03:00:00Z' }, now)).toBe(
      false
    );
    expect(isTicketHistory({ status: 'issued', start_at: '2026-11-30T12:00:00Z' }, now)).toBe(true);
    expect(isTicketHistory({ status: 'checked_in', start_at: '2026-12-14T03:00:00Z' }, now)).toBe(
      true
    );
    expect(isTicketHistory({ status: 'cancelled', start_at: '2026-12-20T03:00:00Z' }, now)).toBe(
      true
    );
  });

  it('describes upcoming showtimes in Vietnam days and part of day', () => {
    expect(describeUpcoming('2026-12-13T12:30:00Z', now)).toBe('Chiếu tối nay'); // 19:30
    expect(describeUpcoming('2026-12-14T03:00:00Z', now)).toBe('Chiếu sáng mai'); // 10:00
    expect(describeUpcoming('2026-12-14T08:00:00Z', now)).toBe('Chiếu chiều mai'); // 15:00
    expect(describeUpcoming('2026-12-16T13:00:00Z', now)).toBe('Còn 3 ngày');
  });

  it('shortens ticket codes', () => {
    expect(shortTicketCode('TK2FD78C11AA22BB33')).toBe('#TK2FD78C');
  });
});
