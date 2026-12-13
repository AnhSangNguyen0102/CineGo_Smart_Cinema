import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import { useCinemas } from '../../hooks/useMovies';
import { useCinemaStore } from '../../store/cinemaStore';
import { cn } from '../../utils/cn';

interface NavbarCinemaSelectProps {
  className?: string;
  /** Full-width list layout for the mobile menu. */
  variant?: 'compact' | 'list';
  onSelected?: () => void;
}

/**
 * Lets the visitor pick their cinema once; the showtime list then shows that cinema first.
 */
export const NavbarCinemaSelect: React.FC<NavbarCinemaSelectProps> = ({
  className,
  variant = 'compact',
  onSelected,
}) => {
  const { data: cinemas = [] } = useCinemas();
  const { cinemaId, setCinemaId } = useCinemaStore();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = cinemas.find((c) => c.id === cinemaId) ?? null;

  // A stored cinema that has since been closed falls back to "all cinemas".
  useEffect(() => {
    if (cinemaId && cinemas.length > 0 && !selected) setCinemaId(null);
  }, [cinemaId, cinemas.length, selected, setCinemaId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const choose = (id: string | null) => {
    setCinemaId(id);
    setIsOpen(false);
    onSelected?.();
  };

  const options = [{ id: null, name: 'Tất cả rạp', address: null as string | null }, ...cinemas];

  if (variant === 'list') {
    return (
      <div className={cn('space-y-1', className)}>
        <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-cinema-muted">
          Rạp của bạn
        </p>
        {options.map((option) => {
          const isSelected = option.id === (selected?.id ?? null);
          return (
            <button
              key={option.id ?? 'all'}
              type="button"
              onClick={() => choose(option.id)}
              className={cn(
                'w-full flex items-center gap-2 px-3 py-2 rounded-btn text-sm text-left transition-colors',
                isSelected ? 'bg-white/10 text-white font-semibold' : 'text-slate-300 hover:bg-white/5'
              )}
            >
              <MapPin className="w-4 h-4 shrink-0 text-brand" />
              <span className="flex-1 truncate">{option.name}</span>
              {isSelected && <Check className="w-4 h-4 text-brand" />}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Chọn rạp, đang chọn: ${selected?.name ?? 'Tất cả rạp'}`}
        className="inline-flex items-center gap-1.5 h-9 max-w-[200px] px-2.5 rounded-btn text-xs font-semibold text-slate-200 hover:text-white hover:bg-white/5 border border-transparent hover:border-white/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <MapPin className="w-3.5 h-3.5 shrink-0 text-brand" />
        <span className="truncate">{selected?.name ?? 'Tất cả rạp'}</span>
        <ChevronDown
          className={cn('w-3.5 h-3.5 shrink-0 text-cinema-muted transition-transform', isOpen && 'rotate-180')}
        />
      </button>

      {isOpen && (
        <ul
          role="listbox"
          aria-label="Danh sách rạp"
          className="absolute left-0 mt-2 w-72 max-h-80 overflow-y-auto rounded-card bg-[#070a1f]/95 border border-white/15 backdrop-blur-2xl shadow-2xl py-1.5 z-50 animate-fade-in"
        >
          {options.map((option) => {
            const isSelected = option.id === (selected?.id ?? null);
            return (
              <li key={option.id ?? 'all'} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => choose(option.id)}
                  className={cn(
                    'w-full flex items-start gap-2.5 px-3.5 py-2 text-left transition-colors cursor-pointer',
                    isSelected ? 'bg-white/10' : 'hover:bg-white/5'
                  )}
                >
                  <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-brand" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-semibold text-white truncate">{option.name}</span>
                    {option.address && (
                      <span className="block text-[11px] text-cinema-muted truncate">{option.address}</span>
                    )}
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 mt-0.5 text-brand" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default NavbarCinemaSelect;
