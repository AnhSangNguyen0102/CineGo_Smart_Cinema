import React, { useCallback, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Keyboard,
  Loader2,
  ScanLine,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import QrScanner from '../components/staff/QrScanner';
import { seatTypeLabel } from '../components/booking/seatTypes';
import {
  checkInTicket,
  CheckInResult,
  describeCheckInError,
  listStaffShowtimes,
} from '../api/staff';
import { useAuthStore } from '../store/authStore';
import {
  formatHallName,
  formatVietnamDateTime,
  formatVietnamTicketDate,
} from '../utils/formatters';
import { cn } from '../utils/cn';

type Outcome =
  | { kind: 'ok'; data: CheckInResult; at: number }
  | { kind: 'used'; data: CheckInResult; at: number }
  | { kind: 'error'; message: string; input: string; at: number };

/** The same code read again within this window is ignored (the camera sees it many times a second). */
const REPEAT_SCAN_MS = 4000;
/** Pause decoding after a result so staff can read it before the next guest. */
const RESULT_HOLD_MS = 1500;
/** Warn when the show starts later than this. */
const EARLY_WARNING_MIN = 30;

function minutesUntil(iso: string, now = Date.now()) {
  return Math.round((new Date(iso).getTime() - now) / 60000);
}

export const StaffCheckInPage: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const [cameraOn, setCameraOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [selectedShowtimeId, setSelectedShowtimeId] = useState('');
  const [current, setCurrent] = useState<Outcome | null>(null);
  const [history, setHistory] = useState<Outcome[]>([]);
  const [holding, setHolding] = useState(false);
  const lastScan = useRef<{ text: string; at: number } | null>(null);
  const holdTimer = useRef<number>();

  const { data: staffShowtimes = [] } = useQuery({
    queryKey: ['staff-showtimes'],
    queryFn: listStaffShowtimes,
    staleTime: 60_000,
  });

  const record = (outcome: Outcome) => {
    setCurrent(outcome);
    setHistory((h) => [outcome, ...h].slice(0, 20));
    setHolding(true);
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => setHolding(false), RESULT_HOLD_MS);
    if (outcome.kind !== 'ok') navigator.vibrate?.(200);
  };

  const mutation = useMutation({
    mutationFn: (input: string) =>
      selectedShowtimeId ? checkInTicket(input, selectedShowtimeId) : checkInTicket(input),
    onSuccess: (data) =>
      record({ kind: data.result === 'checked_in' ? 'ok' : 'used', data, at: Date.now() }),
    onError: (err, input) =>
      record({ kind: 'error', message: describeCheckInError(err), input, at: Date.now() }),
  });

  const submit = useCallback(
    (input: string) => {
      const value = input.trim();
      if (!value || mutation.isPending) return;
      mutation.mutate(value);
    },
    [mutation]
  );

  const handleScan = useCallback(
    (text: string) => {
      const now = Date.now();
      if (
        lastScan.current &&
        lastScan.current.text === text &&
        now - lastScan.current.at < REPEAT_SCAN_MS
      )
        return;
      lastScan.current = { text, at: now };
      submit(text);
    },
    [submit]
  );

  const handleManual = (e: React.FormEvent) => {
    e.preventDefault();
    submit(manualCode);
    setManualCode('');
  };

  const admitted = history.filter((h) => h.kind === 'ok').length;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-brand">
              Nhân viên
            </span>
            <h1 className="text-3xl font-extrabold text-white">Soát vé</h1>
            <p className="text-sm text-cinema-muted mt-1">
              Quét mã QR trên vé của khách, hoặc nhập mã vé nếu không quét được.
            </p>
          </div>
          <div className="text-right text-xs text-cinema-muted">
            <p>
              Ca của <span className="font-semibold text-slate-200">{user?.full_name}</span>
            </p>
            <p>
              Đã cho vào: <span className="font-bold text-emerald-300 text-sm">{admitted}</span>{' '}
              khách
            </p>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          {/* Scanner + manual entry */}
          <section className="space-y-4">
            <div className="rounded-2xl bg-[#0b0f24]/90 border border-white/10 p-4">
              <label
                htmlFor="staff-showtime"
                className="text-sm font-bold text-white flex items-center gap-2 mb-2"
              >
                <Clock className="w-4 h-4 text-brand" /> Suất chiếu đang soát
              </label>
              <select
                id="staff-showtime"
                value={selectedShowtimeId}
                onChange={(e) => setSelectedShowtimeId(e.target.value)}
                className="w-full h-10 px-3 rounded-btn bg-white/5 border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-brand"
              >
                <option className="bg-[#0b0f24] text-white" value="">
                  Tất cả suất chiếu (không lọc theo suất)
                </option>
                {staffShowtimes.map((st) => (
                  <option className="bg-[#0b0f24] text-white" key={st.id} value={st.id}>
                    {formatVietnamDateTime(st.start_at)} · {st.movie_title} — {st.cinema_name} (
                    {formatHallName(st.hall_name)})
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-cinema-muted">
                Chọn một suất chiếu để tự động từ chối vé thuộc suất chiếu khác.
              </p>
            </div>

            <div className="rounded-2xl bg-[#0b0f24]/90 border border-white/10 p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <ScanLine className="w-4 h-4 text-brand" /> Quét QR
                </h2>
                <button
                  type="button"
                  onClick={() => setCameraOn((v) => !v)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer',
                    cameraOn
                      ? 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                      : 'border-brand bg-brand text-white hover:bg-brand/90'
                  )}
                >
                  {cameraOn ? (
                    <CameraOff className="w-3.5 h-3.5" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  {cameraOn ? 'Tắt camera' : 'Bật camera'}
                </button>
              </div>
              {cameraOn ? (
                <QrScanner onScan={handleScan} paused={holding || mutation.isPending} />
              ) : (
                <button
                  type="button"
                  onClick={() => setCameraOn(true)}
                  className="aspect-square w-full rounded-2xl border border-dashed border-white/20 bg-white/[0.03] hover:bg-white/[0.06] flex flex-col items-center justify-center gap-3 text-cinema-muted transition-colors cursor-pointer"
                >
                  <Camera className="w-10 h-10" />
                  <span className="text-sm">Bấm để bật camera và bắt đầu quét</span>
                </button>
              )}
            </div>

            <form
              onSubmit={handleManual}
              className="rounded-2xl bg-[#0b0f24]/90 border border-white/10 p-4"
            >
              <label
                htmlFor="manual-code"
                className="text-sm font-bold text-white flex items-center gap-2 mb-3"
              >
                <Keyboard className="w-4 h-4 text-brand" /> Nhập mã vé
              </label>
              <div className="flex gap-2">
                <input
                  id="manual-code"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="VD: TK56ECE589EC6FB1CA"
                  autoComplete="off"
                  spellCheck={false}
                  className="flex-1 min-w-0 h-10 px-3 rounded-btn bg-white/5 border border-white/15 text-sm font-mono text-white placeholder:text-cinema-subtle focus:outline-none focus:border-brand"
                />
                <button
                  type="submit"
                  disabled={!manualCode.trim() || mutation.isPending}
                  className="h-10 px-4 rounded-btn bg-brand text-white text-sm font-bold hover:bg-brand/90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Soát vé
                </button>
              </div>
              <p className="mt-2 text-[11px] text-cinema-muted">
                Nhận cả mã vé in dưới QR lẫn chuỗi QR token (khi demo).
              </p>
            </form>
          </section>

          {/* Result + history */}
          <section className="space-y-4">
            <ResultPanel outcome={current} isPending={mutation.isPending} />

            <div className="rounded-2xl bg-[#0b0f24]/90 border border-white/10 p-4">
              <h2 className="text-sm font-bold text-white mb-3">Lượt quét trong ca</h2>
              {history.length === 0 ? (
                <p className="text-sm text-cinema-muted">Chưa có lượt quét nào.</p>
              ) : (
                <ul className="divide-y divide-white/5" aria-label="Lịch sử soát vé">
                  {history.map((h) => (
                    <li key={h.at} className="py-2 flex items-center gap-3 text-sm">
                      {h.kind === 'ok' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : h.kind === 'used' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                      )}
                      <span className="flex-1 min-w-0 truncate text-slate-200">
                        {h.kind === 'error'
                          ? h.message
                          : `${h.data.seat_label} · ${h.data.movie_title}`}
                      </span>
                      <span className="font-mono text-[11px] text-cinema-muted shrink-0">
                        {h.kind === 'error' ? '' : h.data.ticket_code}
                      </span>
                      <span className="text-[11px] text-cinema-subtle tabular-nums shrink-0">
                        {new Date(h.at).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

const ResultPanel: React.FC<{ outcome: Outcome | null; isPending: boolean }> = ({
  outcome,
  isPending,
}) => {
  if (isPending) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0b0f24]/90 p-8 flex items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-5 h-5 animate-spin" /> Đang kiểm tra vé...
      </div>
    );
  }

  if (!outcome) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0b0f24]/90 p-8 text-center">
        <ScanLine className="w-10 h-10 text-cinema-muted mx-auto mb-2" />
        <p className="text-sm text-slate-300">Đưa mã QR vào khung camera hoặc nhập mã vé.</p>
        <p className="text-xs text-cinema-muted mt-1">Kết quả sẽ hiện ở đây.</p>
      </div>
    );
  }

  if (outcome.kind === 'error') {
    return (
      <div role="status" className="rounded-2xl border-2 border-red-500/60 bg-red-500/10 p-6">
        <div className="flex items-center gap-3">
          <XCircle className="w-10 h-10 text-red-400 shrink-0" />
          <div>
            <p className="text-xl font-black text-red-300 uppercase tracking-wide">Không cho vào</p>
            <p className="text-sm text-red-100">{outcome.message}</p>
          </div>
        </div>
      </div>
    );
  }

  const { data } = outcome;
  const ok = outcome.kind === 'ok';
  const { time, date } = formatVietnamTicketDate(data.showtime_start);
  const startsIn = minutesUntil(data.showtime_start);

  return (
    <div
      role="status"
      className={cn(
        'rounded-2xl border-2 p-6',
        ok ? 'border-emerald-500/60 bg-emerald-500/10' : 'border-amber-500/60 bg-amber-500/10'
      )}
    >
      <div className="flex items-center gap-3">
        {ok ? (
          <CheckCircle2 className="w-10 h-10 text-emerald-400 shrink-0" />
        ) : (
          <AlertTriangle className="w-10 h-10 text-amber-400 shrink-0" />
        )}
        <div>
          <p
            className={cn(
              'text-xl font-black uppercase tracking-wide',
              ok ? 'text-emerald-300' : 'text-amber-300'
            )}
          >
            {ok ? 'Hợp lệ – mời vào' : 'Vé đã được sử dụng'}
          </p>
          <p className="text-sm text-slate-200">
            {ok
              ? 'Đã ghi nhận check-in.'
              : `Đã soát lúc ${formatVietnamDateTime(data.checked_in_at)}.`}
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 items-end">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-cinema-muted">Ghế</p>
          <p className="text-5xl font-black text-white leading-none">{data.seat_label}</p>
          {data.seat_type && (
            <p className="text-xs font-semibold text-slate-300 mt-1">
              {seatTypeLabel(data.seat_type)}
            </p>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-lg font-extrabold text-white truncate">{data.movie_title}</p>
          <p className="text-sm text-slate-300">
            {time} · {date}
          </p>
          {(data.cinema_name || data.hall_name) && (
            <p className="text-sm font-semibold text-slate-200">
              {[data.cinema_name, data.hall_name && formatHallName(data.hall_name)]
                .filter(Boolean)
                .join(' — ')}
            </p>
          )}
          <p className="font-mono text-xs text-cinema-muted mt-0.5">{data.ticket_code}</p>
        </div>
      </div>

      {ok && startsIn > EARLY_WARNING_MIN && (
        <p className="mt-4 flex items-center gap-2 text-xs font-semibold text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-md px-3 py-2">
          <Clock className="w-3.5 h-3.5" />
          Suất chiếu còn {startsIn >= 120
            ? `${Math.floor(startsIn / 60)} giờ`
            : `${startsIn} phút`}{' '}
          nữa mới bắt đầu, hãy kiểm tra khách có vào đúng giờ không.
        </p>
      )}
    </div>
  );
};

export default StaffCheckInPage;
