import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  X,
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { getTicketDetail, TicketItem } from '../../api/tickets';
import { seatTypeLabel } from '../booking/seatTypes';
import {
  formatHallName,
  formatVietnamDateTime,
  formatVietnamTicketDate,
} from '../../utils/formatters';
import { isTicketHistory } from '../../utils/tickets';
import { downloadDataUrl, renderTicketPng } from '../../utils/ticketImage';
import { ticketDetailQueryKey } from '../../utils/customerCache';
import { useAuthStore } from '../../store/authStore';
import { cn } from '../../utils/cn';
import { tmdbImage } from '../../utils/tmdbImage';

interface StatusBadge {
  label: string;
  className: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface TicketDetailModalProps {
  ticketCode: string;
  /** All tickets of the user; tickets of the same showtime become "other seats" to flip through. */
  tickets: TicketItem[];
  getBadge: (ticket: TicketItem) => StatusBadge;
  onSelect: (ticketCode: string) => void;
  onClose: () => void;
}

const sameShowtime = (a: TicketItem, b: TicketItem) =>
  a.start_at === b.start_at &&
  a.movie_title === b.movie_title &&
  a.cinema_name === b.cinema_name &&
  a.hall_name === b.hall_name;

/** Copy text and flash a confirmation for a moment. */
function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setCopied(null);
    }
  };
  return { copied, copy };
}

/** Ticket detail shown as a boarding-pass style stub: movie facts on top, QR below the tear line. */
export const TicketDetailModal: React.FC<TicketDetailModalProps> = ({
  ticketCode,
  tickets,
  getBadge,
  onSelect,
  onClose,
}) => {
  const qrRef = useRef<HTMLCanvasElement>(null);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const { copied, copy } = useCopy();

  // Fresh data (and a fresh signed QR) for the ticket on screen
  const {
    data: detail,
    isLoading,
    isError,
    refetch,
  } = useQuery<TicketItem>({
    queryKey: ticketDetailQueryKey(userId, ticketCode),
    queryFn: () => getTicketDetail(ticketCode),
  });

  const listed = tickets.find((t) => t.ticket_code === ticketCode) || null;
  const ticket = detail || listed;

  const siblings = useMemo(() => {
    if (!ticket) return [];
    const pool = listed ? tickets : [...tickets, ticket];
    return pool
      .filter((t) => sameShowtime(t, ticket))
      .sort((a, b) => a.seat_label.localeCompare(b.seat_label, undefined, { numeric: true }));
  }, [tickets, listed, ticket]);
  const position = siblings.findIndex((t) => t.ticket_code === ticketCode);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (siblings.length > 1 && position >= 0) {
        if (e.key === 'ArrowLeft' && position > 0) onSelect(siblings[position - 1].ticket_code);
        if (e.key === 'ArrowRight' && position < siblings.length - 1)
          onSelect(siblings[position + 1].ticket_code);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onSelect, siblings, position]);

  const handleDownload = () => {
    if (!ticket || !qrRef.current) return;
    const png = renderTicketPng(ticket, qrRef.current);
    if (png) downloadDataUrl(png, `ve-cinego-${ticket.ticket_code}.png`);
  };

  // Rendered into <body> so it sits above the sticky navbar (main creates its own stacking context).
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết vé điện tử"
      className="fixed inset-0 z-[100] flex items-start justify-center px-4 py-14 bg-black/80 backdrop-blur-md animate-fade-in overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-sm my-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute -top-11 right-0 p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Đóng Modal QR"
        >
          <X className="w-5 h-5" />
        </button>

        {isLoading && !ticket ? (
          <div className="rounded-2xl bg-[#0b0f24] border border-white/15 py-16 flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-cinema-muted">Đang tải thông tin vé...</p>
          </div>
        ) : isError && !ticket ? (
          <div className="rounded-2xl bg-[#0b0f24] border border-white/15 py-10 text-center">
            <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-white mb-3">Không thể tải thông tin vé</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1.5 bg-brand text-white rounded text-xs font-bold cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : ticket ? (
          (() => {
            const badge = getBadge(ticket);
            const BadgeIcon = badge.icon;
            const isPast = isTicketHistory(ticket);
            const { time, date } = formatVietnamTicketDate(ticket.start_at);
            const checkedIn = ticket.checked_in_at
              ? formatVietnamDateTime(ticket.checked_in_at)
              : null;

            return (
              <div className="relative rounded-2xl bg-[#0b0f24] border border-white/15 shadow-2xl overflow-hidden">
                <div className="h-1.5 bg-gradient-to-r from-brand to-rose-400" aria-hidden="true" />

                {/* Stub top: movie */}
                <div className="p-5 pb-4">
                  <div className="flex gap-3.5">
                    <div className="w-14 aspect-[2/3] shrink-0 rounded-md overflow-hidden bg-white/5 border border-white/10 flex items-center justify-center">
                      {ticket.poster_url ? (
                        <img
                          src={tmdbImage(ticket.poster_url, 'w185')}
                          alt=""
                          className={cn('w-full h-full object-cover', isPast && 'grayscale')}
                        />
                      ) : (
                        <Film className="w-5 h-5 text-cinema-muted" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-brand">
                        Chi tiết vé điện tử
                      </span>
                      <h3 className="text-base font-extrabold text-white leading-snug line-clamp-2">
                        {ticket.movie_title}
                      </h3>
                      <span
                        className={cn(
                          'mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full',
                          badge.className
                        )}
                      >
                        <BadgeIcon className="w-3 h-3" /> {badge.label}
                      </span>
                    </div>
                  </div>

                  {/* Info grid */}
                  <dl className="mt-4 grid grid-cols-3 gap-x-3 gap-y-3">
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-cinema-muted">
                        Ngày
                      </dt>
                      <dd className="text-sm font-bold text-white">{date.split(', ').pop()}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-cinema-muted">
                        Giờ
                      </dt>
                      <dd className="text-sm font-bold text-white">{time}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-cinema-muted">
                        Phòng
                      </dt>
                      <dd className="text-sm font-bold text-white">
                        {formatHallName(ticket.hall_name)}
                      </dd>
                    </div>
                    <div className="col-span-3 rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-cinema-muted">
                          Ghế
                        </dt>
                        <dd className="text-3xl font-black text-white leading-tight">
                          {ticket.seat_label}
                          {ticket.seat_type && (
                            <span className="ml-2 text-sm font-bold text-cinema-muted">
                              · {seatTypeLabel(ticket.seat_type)}
                            </span>
                          )}
                        </dd>
                      </div>
                      <dd className="text-right text-[11px] text-cinema-muted leading-snug">
                        {ticket.cinema_name}
                      </dd>
                    </div>
                  </dl>

                  {checkedIn && (
                    <p className="mt-3 text-xs font-semibold text-slate-300">
                      Đã soát vé lúc {checkedIn}
                    </p>
                  )}
                </div>

                {/* Tear line with notches */}
                <div className="relative h-6" aria-hidden="true">
                  <div className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-white/15" />
                  <div className="absolute -left-3 top-0 w-6 h-6 rounded-full bg-black/80 border border-white/15" />
                  <div className="absolute -right-3 top-0 w-6 h-6 rounded-full bg-black/80 border border-white/15" />
                </div>

                {/* Stub bottom: QR */}
                <div className="px-5 pt-3 pb-5 text-center">
                  {isPast && (
                    <p className="mb-3 text-[11px] font-semibold text-slate-300 bg-white/5 border border-white/10 rounded-md py-1.5">
                      Vé này không còn dùng để vào rạp.
                    </p>
                  )}
                  <div
                    className={cn(
                      'bg-white p-3 rounded-xl inline-block shadow-lg',
                      isPast && 'opacity-40'
                    )}
                  >
                    <QRCodeCanvas
                      ref={qrRef}
                      value={ticket.qr_token}
                      size={208}
                      level="H"
                      marginSize={2}
                    />
                  </div>

                  <div className="mt-2.5 flex items-center justify-center gap-1.5">
                    <span className="font-mono text-sm font-bold text-slate-100 tracking-wider">
                      {ticket.ticket_code}
                    </span>
                    <button
                      type="button"
                      onClick={() => copy('code', ticket.ticket_code)}
                      className="p-1 rounded text-cinema-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                      aria-label="Sao chép mã vé"
                    >
                      {copied === 'code' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-cinema-muted mt-1">
                    Xuất trình mã QR này tại cổng soát vé.
                  </p>

                  {/* Actions */}
                  <div className="mt-4 flex items-center justify-center gap-2">
                    {siblings.length > 1 && position >= 0 ? (
                      <div className="flex items-center rounded-full border border-white/15 bg-white/5">
                        <button
                          type="button"
                          disabled={position === 0}
                          onClick={() => onSelect(siblings[position - 1].ticket_code)}
                          className="p-2 rounded-l-full text-slate-200 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          aria-label="Vé trước"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span
                          className="px-1 text-xs font-semibold text-slate-200 tabular-nums"
                          aria-live="polite"
                        >
                          Ghế {ticket.seat_label} ({position + 1}/{siblings.length})
                        </span>
                        <button
                          type="button"
                          disabled={position === siblings.length - 1}
                          onClick={() => onSelect(siblings[position + 1].ticket_code)}
                          className="p-2 rounded-r-full text-slate-200 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          aria-label="Vé tiếp theo"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Tải ảnh vé
                    </button>
                  </div>

                  {/* Raw token for staff check-in demos, out of the way */}
                  <details className="mt-4 text-left group">
                    <summary className="text-[11px] text-cinema-muted/70 hover:text-cinema-muted cursor-pointer select-none">
                      Dữ liệu kỹ thuật
                    </summary>
                    <div className="mt-1.5 flex items-start gap-2">
                      <p className="flex-1 font-mono text-[10px] text-slate-500 break-all bg-black/40 p-2 rounded border border-white/10 max-h-14 overflow-y-auto">
                        {ticket.qr_token}
                      </p>
                      <button
                        type="button"
                        onClick={() => copy('token', ticket.qr_token)}
                        className="shrink-0 text-[11px] text-cinema-muted hover:text-white cursor-pointer"
                      >
                        {copied === 'token' ? 'Đã sao chép' : 'Sao chép QR token'}
                      </button>
                    </div>
                  </details>
                </div>
              </div>
            );
          })()
        ) : null}
      </div>
    </div>,
    document.body
  );
};

export default TicketDetailModal;
