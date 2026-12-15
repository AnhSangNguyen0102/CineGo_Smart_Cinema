import React from 'react';
import { Accessibility, Check, Crown, X } from 'lucide-react';
import { cn } from '../../utils/cn';
import { formatCurrencyVND } from '../../utils/formatters';
import { seatTypeLabel } from './seatTypes';

export type SeatVisualState = 'available' | 'selected' | 'held' | 'sold';

/** Colour of a seat by type when it can be picked. */
const AVAILABLE_STYLES: Record<string, string> = {
  standard:
    'bg-gradient-to-b from-slate-400/80 to-slate-600/80 border-slate-300/40 text-white hover:from-slate-300 hover:to-slate-500',
  accessible:
    'bg-gradient-to-b from-sky-400/70 to-sky-700/70 border-sky-300/40 text-white hover:from-sky-300 hover:to-sky-600',
  vip: 'bg-gradient-to-b from-amber-300 to-amber-600 border-amber-200/60 text-amber-950 hover:from-amber-200 hover:to-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.25)]',
  couple:
    'bg-gradient-to-b from-pink-400 to-pink-700 border-pink-300/60 text-white hover:from-pink-300 hover:to-pink-600 shadow-[0_0_10px_rgba(236,72,153,0.25)]',
};

const STATE_STYLES: Record<Exclude<SeatVisualState, 'available'>, string> = {
  selected:
    'bg-gradient-to-b from-emerald-400 to-emerald-600 border-emerald-200 text-white ring-2 ring-emerald-300/70 shadow-[0_0_16px_rgba(16,185,129,0.6)] -translate-y-0.5',
  held: 'bg-gradient-to-b from-orange-400/60 to-orange-700/60 border-orange-300/40 text-orange-100/80 cursor-not-allowed',
  sold: 'bg-slate-800/70 border-slate-700/70 text-slate-500 cursor-not-allowed',
};

const STATE_LABELS: Record<SeatVisualState, string> = {
  available: 'còn trống',
  selected: 'đang chọn',
  held: 'đang được giữ',
  sold: 'đã bán',
};

interface SeatButtonProps {
  label: string;
  seatNumber: number;
  seatType: string;
  price: number;
  state: SeatVisualState;
  onClick: () => void;
}

/** One seat on the map, drawn as a cinema chair: rounded back, armrests and a seat cushion. */
export const SeatButton: React.FC<SeatButtonProps> = ({ label, seatNumber, seatType, price, state, onClick }) => {
  const isCouple = seatType === 'couple';
  const disabled = state === 'held' || state === 'sold';
  const typeLabel = seatTypeLabel(seatType);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={`Ghế ${label} · ${typeLabel} · ${formatCurrencyVND(price)}`}
      aria-label={`Ghế ${label}, ${typeLabel}, ${STATE_LABELS[state]}`}
      aria-pressed={state === 'selected'}
      className={cn(
        'relative h-7 sm:h-9 shrink-0 border rounded-t-[11px] rounded-b-md select-none',
        'flex items-center justify-center text-[10px] sm:text-xs font-bold tabular-nums',
        'transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
        // armrests + cushion edge
        'shadow-[inset_3px_0_0_rgba(0,0,0,0.18),inset_-3px_0_0_rgba(0,0,0,0.18)]',
        "after:content-[''] after:absolute after:inset-x-1.5 after:bottom-1 after:h-[3px] after:rounded-full after:bg-black/20",
        isCouple ? 'w-14 sm:w-[4.75rem]' : 'w-[26px] sm:w-9',
        state === 'available' ? cn(AVAILABLE_STYLES[seatType] ?? AVAILABLE_STYLES.standard, 'cursor-pointer hover:-translate-y-0.5') : STATE_STYLES[state]
      )}
    >
      {state === 'sold' ? (
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      ) : seatType === 'accessible' && state === 'available' ? (
        <Accessibility className="w-3.5 h-3.5" aria-hidden="true" />
      ) : (
        <span>{seatNumber}</span>
      )}

      {seatType === 'vip' && state === 'available' && (
        <Crown className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 text-amber-200 drop-shadow" aria-hidden="true" />
      )}
      {state === 'selected' && (
        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-400 border-2 border-[#070a1f] flex items-center justify-center">
          <Check className="w-2.5 h-2.5 text-white" strokeWidth={4} aria-hidden="true" />
        </span>
      )}
    </button>
  );
};

export default SeatButton;
