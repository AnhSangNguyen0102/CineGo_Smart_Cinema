import React from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { cn } from '../../utils/cn';

const STEPS = ['Chọn suất chiếu', 'Chọn ghế', 'Bắp nước & Thanh toán', 'Vé của tôi'] as const;

interface BookingStepperProps {
  /** 1-based index of the step the user is on. */
  current: 1 | 2 | 3 | 4;
  className?: string;
}

/** Progress through the booking flow, shown under the navbar on booking pages. */
export const BookingStepper: React.FC<BookingStepperProps> = ({ current, className }) => (
  <nav
    aria-label="Tiến trình đặt vé"
    className={cn('relative z-10 border-y border-white/10 bg-[#070a1f]/60 backdrop-blur-md', className)}
  >
    <ol className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-start sm:justify-center gap-2 sm:gap-3 overflow-x-auto no-scrollbar text-xs sm:text-[13px] font-semibold whitespace-nowrap">
      {STEPS.map((label, idx) => {
        const step = idx + 1;
        const isDone = step < current;
        const isCurrent = step === current;
        return (
          <li key={label} className="flex items-center gap-2 sm:gap-3">
            <span
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'inline-flex items-center gap-1.5',
                isDone && 'text-emerald-400',
                isCurrent && 'text-white',
                !isDone && !isCurrent && 'text-cinema-muted'
              )}
            >
              <span
                className={cn(
                  'inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold border',
                  isDone && 'bg-emerald-500/15 border-emerald-500/50',
                  isCurrent && 'bg-brand border-brand text-white shadow-[0_0_10px_rgba(229,9,20,0.6)]',
                  !isDone && !isCurrent && 'border-white/20'
                )}
              >
                {isDone ? <Check className="w-3 h-3" /> : step}
              </span>
              {label}
            </span>
            {step < STEPS.length && <ChevronRight className="w-3.5 h-3.5 text-white/25" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  </nav>
);

export default BookingStepper;
