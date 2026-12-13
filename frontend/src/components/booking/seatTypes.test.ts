import { describe, expect, it } from 'vitest';
import { summarizeSeats } from './seatTypes';

describe('summarizeSeats', () => {
  it('groups seats by type in display order with natural sorting', () => {
    expect(
      summarizeSeats([
        { label: 'D7', seat_type: 'vip' },
        { label: 'C10', seat_type: 'standard' },
        { label: 'B6', seat_type: 'standard' },
        { label: 'F2', seat_type: 'couple' },
      ])
    ).toBe('B6, C10 (Thường), D7 (VIP), F2 (Ghế đôi)');
  });

  it('returns an empty string for no seats', () => {
    expect(summarizeSeats([])).toBe('');
  });
});
