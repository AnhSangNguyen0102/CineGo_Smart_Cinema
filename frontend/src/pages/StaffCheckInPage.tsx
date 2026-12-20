import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  QrCode,
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Ticket,
  Clock,
  Armchair,
  Film,
  History,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import { checkInTicket, CheckInResponse, listStaffShowtimes } from '../api/tickets';
import { ShowtimeOut } from '../types/movie';
import { formatVietnamDateTime } from '../utils/formatters';

interface ScanOutcome {
  id: string;
  scannedAt: string;
  tokenPreview: string;
  outcome: 'checked_in' | 'already_used' | 'error';
  data?: CheckInResponse;
  errorMessage?: string;
}

export const StaffCheckInPage: React.FC = () => {
  const [selectedShowtimeId, setSelectedShowtimeId] = useState<string>('');
  const [qrTokenInput, setQrTokenInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [latestOutcome, setLatestOutcome] = useState<ScanOutcome | null>(null);
  const [scanHistory, setScanHistory] = useState<ScanOutcome[]>([]);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<any>(null);
  const lastScannedRef = useRef<{ token: string; ts: number }>({ token: '', ts: 0 });

  const { data: showtimes = [], isLoading: isShowtimesLoading } = useQuery<ShowtimeOut[]>({
    queryKey: ['staff-showtimes'],
    queryFn: listStaffShowtimes,
  });

  const performCheckIn = async (rawToken: string) => {
    const token = rawToken.trim();
    if (!token) return;

    setIsSubmitting(true);
    const scannedAt = new Date().toISOString();
    const tokenPreview = token.length > 20 ? `${token.slice(0, 10)}...${token.slice(-8)}` : token;

    try {
      const res = await checkInTicket(token, selectedShowtimeId || undefined);
      const item: ScanOutcome = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        scannedAt,
        tokenPreview,
        outcome: res.result,
        data: res,
      };
      setLatestOutcome(item);
      setScanHistory((prev) => [item, ...prev.slice(0, 19)]);
      setQrTokenInput('');
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail ||
        err?.message ||
        'Mã QR không hợp lệ hoặc không thể soát vé.';
      const item: ScanOutcome = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        scannedAt,
        tokenPreview,
        outcome: 'error',
        errorMessage: detail,
      };
      setLatestOutcome(item);
      setScanHistory((prev) => [item, ...prev.slice(0, 19)]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrTokenInput.trim() || isSubmitting) return;
    performCheckIn(qrTokenInput);
  };

  useEffect(() => {
    let cancelled = false;

    const stopScanner = async () => {
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            await scannerRef.current.stop();
          }
          await scannerRef.current.clear();
        } catch {
          // Ignore cleanup errors
        }
        scannerRef.current = null;
      }
    };

    if (!cameraActive) {
      stopScanner();
      return;
    }

    (async () => {
      setCameraError(null);
      try {
        const mod = await import('html5-qrcode');
        if (cancelled) return;
        const Html5QrcodeCtor = mod.Html5Qrcode;
        const scanner = new Html5QrcodeCtor('cinego-qr-reader');
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText: string) => {
            const now = Date.now();
            if (
              lastScannedRef.current.token === decodedText &&
              now - lastScannedRef.current.ts < 3000
            ) {
              return;
            }
            lastScannedRef.current = { token: decodedText, ts: now };
            setQrTokenInput(decodedText);
            performCheckIn(decodedText);
          },
          () => {
            // Ignore frame decode misses
          }
        );
      } catch (err: any) {
        if (!cancelled) {
          setCameraError(
            err?.message ||
              'Không thể truy cập camera thiết bị. Vui lòng cấp quyền camera hoặc nhập mã thủ công.'
          );
          setCameraActive(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      stopScanner();
    };
  }, [cameraActive]);

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.85, starOpacity: 0.8 }}
        shootingStars={{ count: 4, angle: 32 }}
        cursorGlow={{ redOpacity: 0.07, indigoOpacity: 0.06, size: 500, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <QrCode className="h-3.5 w-3.5" />
              Staff Gate Check-In
            </span>
            <h1 className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-white">
              Soát vé QR tại cổng rạp
            </h1>
            <p className="mt-1 text-sm text-cinema-muted">
              Quét mã QR bằng camera hoặc nhập/dán mã QR để xác thực vé và ghi nhận check-in.
            </p>
          </div>

          <div className="w-full md:w-80">
            <label htmlFor="staff-showtime-select" className="block text-xs font-semibold text-cinema-muted mb-1.5">
              Lọc theo suất chiếu (Tùy chọn)
            </label>
            <select
              id="staff-showtime-select"
              value={selectedShowtimeId}
              onChange={(e) => setSelectedShowtimeId(e.target.value)}
              disabled={isShowtimesLoading}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark/85 px-3.5 py-2.5 text-sm text-white focus:border-brand focus:outline-none"
            >
              <option value="">Tất cả suất chiếu đang mở</option>
              {showtimes.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.movie_title} · {st.hall_name} ({formatVietnamDateTime(st.start_at)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Scanner + Manual Input */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-white">Quét hoặc nhập mã QR</h2>
                <button
                  type="button"
                  onClick={() => setCameraActive((v) => !v)}
                  className={`inline-flex items-center gap-2 rounded-btn px-3.5 py-2 text-xs font-bold transition ${
                    cameraActive
                      ? 'bg-red-500/20 border border-red-500/40 text-red-200 hover:bg-red-500/30'
                      : 'bg-cinema-cardElevated border border-cinema-border text-white hover:border-brand'
                  }`}
                >
                  {cameraActive ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
                  {cameraActive ? 'Tắt Camera' : 'Bật Camera Quét QR'}
                </button>
              </div>

              {cameraError && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {cameraError}
                </div>
              )}

              <div
                id="cinego-qr-reader"
                className={`overflow-hidden rounded-xl border border-cinema-border bg-cinema-dark/80 ${
                  cameraActive ? 'min-h-[260px]' : 'hidden'
                }`}
              />

              <form onSubmit={handleManualSubmit} className="space-y-3">
                <label htmlFor="manual-qr-input" className="block text-xs font-semibold text-cinema-muted">
                  Nhập / Quét máy đọc mã vạch (QR Token)
                </label>
                <input
                  id="manual-qr-input"
                  type="text"
                  value={qrTokenInput}
                  onChange={(e) => setQrTokenInput(e.target.value)}
                  placeholder="Dán chuỗi qr_token của khách hàng..."
                  className="w-full rounded-xl border border-cinema-border bg-cinema-dark/85 px-4 py-3 font-mono text-xs text-white placeholder:text-cinema-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
                <button
                  type="submit"
                  disabled={isSubmitting || !qrTokenInput.trim()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-btn bg-brand px-4 py-3 text-sm font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand/90 disabled:opacity-60 transition"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Đang xác thực vé...
                    </>
                  ) : (
                    <>
                      <QrCode className="h-4 w-4" />
                      Xác nhận Soát vé
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* Right: Outcome Status Card */}
          <div className="lg:col-span-6 space-y-5">
            {!latestOutcome ? (
              <div className="h-full min-h-[280px] rounded-2xl border border-dashed border-cinema-border bg-cinema-surface/60 p-8 flex flex-col items-center justify-center text-center">
                <QrCode className="h-12 w-12 text-cinema-subtle mb-3" />
                <p className="text-base font-bold text-white">Sẵn sàng soát vé</p>
                <p className="mt-1 text-sm text-cinema-muted max-w-sm">
                  Kết quả xác thực vé hợp lệ, đã sử dụng hoặc sai suất chiếu sẽ hiển thị ngay tại đây.
                </p>
              </div>
            ) : latestOutcome.outcome === 'checked_in' && latestOutcome.data ? (
              <div
                role="status"
                className="rounded-2xl border-2 border-emerald-500/60 bg-emerald-950/40 backdrop-blur-xl p-6 space-y-4 shadow-xl"
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-9 w-9 text-emerald-400 shrink-0" />
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                      VÉ HỢP LỆ — CHECK-IN THÀNH CÔNG
                    </span>
                    <h3 className="text-2xl font-extrabold text-white">
                      {latestOutcome.data.ticket_code}
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-black/30 p-4 text-sm">
                  <div className="flex items-center gap-2 text-emerald-100">
                    <Film className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span className="font-semibold">{latestOutcome.data.movie_title}</span>
                  </div>
                  <div className="flex items-center gap-2 text-emerald-100">
                    <Armchair className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>
                      Ghế: <strong className="text-white">{latestOutcome.data.seat_label}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-emerald-100">
                    <Clock className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Suất: {formatVietnamDateTime(latestOutcome.data.showtime_start)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-emerald-100">
                    <Ticket className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Check-in: {formatVietnamDateTime(latestOutcome.data.checked_in_at)}</span>
                  </div>
                </div>
              </div>
            ) : latestOutcome.outcome === 'already_used' && latestOutcome.data ? (
              <div
                role="status"
                className="rounded-2xl border-2 border-amber-500/60 bg-amber-950/35 backdrop-blur-xl p-6 space-y-4 shadow-xl"
              >
                <div className="flex items-center gap-3">
                  <AlertTriangle className="h-9 w-9 text-amber-400 shrink-0" />
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      CẢNH BÁO — VÉ ĐÃ SỬ DỤNG TRƯỚC ĐÓ
                    </span>
                    <h3 className="text-2xl font-extrabold text-white">
                      {latestOutcome.data.ticket_code}
                    </h3>
                  </div>
                </div>

                <div className="rounded-xl bg-black/30 p-4 text-sm text-amber-100 space-y-1.5">
                  <p>
                    Phim: <strong>{latestOutcome.data.movie_title}</strong> · Ghế{' '}
                    <strong>{latestOutcome.data.seat_label}</strong>
                  </p>
                  <p>
                    Đã check-in trước đó lúc:{' '}
                    <strong className="text-white">
                      {formatVietnamDateTime(latestOutcome.data.checked_in_at)}
                    </strong>
                  </p>
                </div>
              </div>
            ) : (
              <div
                role="alert"
                className="rounded-2xl border-2 border-red-500/60 bg-red-950/35 backdrop-blur-xl p-6 space-y-3 shadow-xl"
              >
                <div className="flex items-center gap-3">
                  <XCircle className="h-9 w-9 text-red-400 shrink-0" />
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-red-300">
                      KHÔNG HỢP LỆ — TỪ CHỐI VÀO RẠP
                    </span>
                    <h3 className="text-xl font-extrabold text-white">Soát vé thất bại</h3>
                  </div>
                </div>
                <p className="rounded-xl bg-black/30 p-4 text-sm text-red-100">
                  {latestOutcome.errorMessage}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Shift Scan History */}
        <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <History className="h-4 w-4 text-accent-gold" />
              Nhật ký quét vé trong ca ({scanHistory.length})
            </h2>
          </div>

          {scanHistory.length === 0 ? (
            <p className="text-sm text-cinema-muted py-4">Chưa có lượt soát vé nào trong phiên làm việc này.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-cinema-border text-xs uppercase text-cinema-subtle">
                  <tr>
                    <th className="py-2.5 pr-4">Thời gian</th>
                    <th className="py-2.5 pr-4">Mã vé / Token</th>
                    <th className="py-2.5 pr-4">Phim & Ghế</th>
                    <th className="py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cinema-border/60">
                  {scanHistory.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4 text-xs text-cinema-muted whitespace-nowrap">
                        {formatVietnamDateTime(item.scannedAt)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-white">
                        {item.data?.ticket_code || item.tokenPreview}
                      </td>
                      <td className="py-3 pr-4 text-xs text-cinema-muted">
                        {item.data
                          ? `${item.data.movie_title} · Ghế ${item.data.seat_label}`
                          : item.errorMessage}
                      </td>
                      <td className="py-3 whitespace-nowrap">
                        {item.outcome === 'checked_in' ? (
                          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                            Hợp lệ
                          </span>
                        ) : item.outcome === 'already_used' ? (
                          <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                            Đã sử dụng
                          </span>
                        ) : (
                          <span className="rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-xs font-semibold text-red-300">
                            Từ chối
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};

export default StaffCheckInPage;
