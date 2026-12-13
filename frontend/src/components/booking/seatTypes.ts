/** Display order and Vietnamese names of the seat types the backend uses. */
export const SEAT_TYPE_ORDER = ['standard', 'accessible', 'vip', 'couple'] as const;

const SEAT_TYPE_LABELS: Record<string, string> = {
  standard: 'Thường',
  accessible: 'Ưu tiên',
  vip: 'VIP',
  couple: 'Ghế đôi',
};

export function seatTypeLabel(seatType: string): string {
  return SEAT_TYPE_LABELS[seatType] ?? seatType;
}

/** "B6, C6 (Thường), D7 (VIP)": seat labels grouped by type in display order. */
export function summarizeSeats(seats: { label: string; seat_type: string }[]): string {
  const groups = new Map<string, string[]>();
  for (const seat of seats) {
    const list = groups.get(seat.seat_type) ?? [];
    list.push(seat.label);
    groups.set(seat.seat_type, list);
  }
  const rank = (type: string) => {
    const idx = (SEAT_TYPE_ORDER as readonly string[]).indexOf(type);
    return idx === -1 ? SEAT_TYPE_ORDER.length : idx;
  };
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([type, labels]) => {
      const sorted = [...labels].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
      return `${sorted.join(', ')} (${seatTypeLabel(type)})`;
    })
    .join(', ');
}
