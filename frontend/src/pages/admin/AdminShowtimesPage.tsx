import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, CalendarClock, Pencil, XCircle, Loader2, AlertCircle, Armchair } from 'lucide-react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminModal from '../../components/admin/AdminModal';
import {
  listAdminShowtimes,
  listAdminMovies,
  listAdminCinemas,
  createAdminShowtime,
  updateAdminShowtime,
  cancelAdminShowtime,
  AdminShowtime,
} from '../../api/admin';
import { extractApiErrorMessage } from '../../api/client';
import { formatCurrencyVND, formatVietnamDateTime } from '../../utils/formatters';
import { extractApiErrorMessage } from '../../utils/errors';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

interface VnDateTimeParts {
  date: string;
  hour: string;
  minute: string;
}

function isoToVnParts(iso?: string): VnDateTimeParts {
  const d = iso ? new Date(iso) : new Date(Date.now() + 24 * 3600 * 1000);
  if (isNaN(d.getTime())) {
    return { date: '', hour: '10', minute: '00' };
  }
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value || '';
  const rawHour = get('hour');
  const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hour,
    minute: get('minute').padStart(2, '0'),
  };
}

function vnPartsToIso(parts: VnDateTimeParts): string | null {
  if (!parts.date || !/^\d{4}-\d{2}-\d{2}$/.test(parts.date)) return null;
  const hh = parts.hour.padStart(2, '0');
  const mm = parts.minute.padStart(2, '0');
  const d = new Date(`${parts.date}T${hh}:${mm}:00+07:00`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

function formatVnPartsDisplay(parts: VnDateTimeParts): string {
  if (!parts.date) return '—';
  const [y, m, d] = parts.date.split('-');
  return `${d}/${m}/${y} ${parts.hour.padStart(2, '0')}:${parts.minute.padStart(2, '0')}`;
}

const SHOWTIME_BADGE: Record<string, string> = {
  scheduled: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  cancelled: 'border-red-500/40 bg-red-500/15 text-red-300',
  completed: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
};

export const AdminShowtimesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [filterMovieId, setFilterMovieId] = useState('');
  const [filterCinemaId, setFilterCinemaId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingShowtime, setEditingShowtime] = useState<AdminShowtime | null>(null);
  const [movieId, setMovieId] = useState('');
  const [hallId, setHallId] = useState('');
  const [startParts, setStartParts] = useState<VnDateTimeParts>({ date: '', hour: '10', minute: '00' });
  const [endParts, setEndParts] = useState<VnDateTimeParts>({ date: '', hour: '12', minute: '00' });
  const [basePrice, setBasePrice] = useState('95000');
  const [language, setLanguage] = useState('English');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<AdminShowtime | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const { data: moviesData } = useQuery({
    queryKey: ['admin-movies-showtime'],
    queryFn: () => listAdminMovies({ page: 1, page_size: 100 }),
  });

  const { data: cinemas = [] } = useQuery({
    queryKey: ['admin-cinemas-showtime'],
    queryFn: listAdminCinemas,
  });

  const { data: showtimes = [], isLoading } = useQuery({
    queryKey: ['admin-showtimes', filterMovieId, filterCinemaId, filterStatus],
    queryFn: () =>
      listAdminShowtimes({
        movie_id: filterMovieId || undefined,
        cinema_id: filterCinemaId || undefined,
        status: filterStatus || undefined,
      }),
  });

  const movies = moviesData?.items || [];
  const allHalls = useMemo(
    () =>
      cinemas.flatMap((c) =>
        c.halls.map((h) => ({
          id: h.id,
          label: `${c.name} · ${h.name} (${h.hall_type})`,
        }))
      ),
    [cinemas]
  );

  const selectedMovie = useMemo(
    () => movies.find((m) => m.id === movieId) || null,
    [movies, movieId]
  );

  const computeEndParts = (selectedMovieId: string, startValue: VnDateTimeParts): VnDateTimeParts | null => {
    const movie = movies.find((m) => m.id === selectedMovieId);
    const startIso = vnPartsToIso(startValue);
    if (!movie || !startIso) return null;
    const endMs = new Date(startIso).getTime() + (movie.duration_minutes + 15) * 60 * 1000;
    return isoToVnParts(new Date(endMs).toISOString());
  };

  const durationSummary = useMemo(() => {
    const startIso = vnPartsToIso(startParts);
    const endIso = vnPartsToIso(endParts);
    if (!startIso || !endIso) return null;
    const diffMinutes = Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000);
    const required = selectedMovie?.duration_minutes ?? 0;
    const valid = diffMinutes > 0 && (required === 0 || diffMinutes >= required);
    return {
      diffMinutes,
      required,
      valid,
      startLabel: formatVnPartsDisplay(startParts),
      endLabel: formatVnPartsDisplay(endParts),
    };
  }, [startParts, endParts, selectedMovie]);

  const openCreateModal = () => {
    const defaultMovie = movies[0]?.id || '';
    const defaultHall = allHalls[0]?.id || '';
    const defaultStart = isoToVnParts();
    setEditingShowtime(null);
    setMovieId(defaultMovie);
    setHallId(defaultHall);
    setStartParts(defaultStart);
    setEndParts(computeEndParts(defaultMovie, defaultStart) || defaultStart);
    setBasePrice('95000');
    setLanguage(movies[0]?.language || 'English');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (st: AdminShowtime) => {
    setEditingShowtime(st);
    setMovieId(st.movie_id);
    setHallId(st.hall_id);
    setStartParts(isoToVnParts(st.start_at));
    setEndParts(isoToVnParts(st.end_at));
    setBasePrice(String(st.base_price));
    setLanguage(st.language || '');
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!movieId || !hallId) throw new Error('Vui lòng chọn phim và phòng chiếu.');
      const startIso = vnPartsToIso(startParts);
      const endIso = vnPartsToIso(endParts);
      if (!startIso || !endIso) {
        throw new Error('Vui lòng chọn đầy đủ ngày và giờ bắt đầu / kết thúc.');
      }
      const diffMinutes = Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000);
      if (diffMinutes <= 0) {
        throw new Error('Thời gian kết thúc phải sau thời gian bắt đầu.');
      }
      if (selectedMovie && diffMinutes < selectedMovie.duration_minutes) {
        throw new Error(
          `Thời lượng suất chiếu (${diffMinutes} phút) ngắn hơn thời lượng phim (${selectedMovie.duration_minutes} phút). Vui lòng điều chỉnh giờ kết thúc.`
        );
      }

      const price = Number(basePrice);
      if (!Number.isFinite(price) || price < 0) {
        throw new Error('Giá vé cơ bản phải lớn hơn hoặc bằng 0.');
      }

      const payload = {
        movie_id: movieId,
        hall_id: hallId,
        start_at: startIso,
        end_at: endIso,
        base_price: price,
        language: language.trim() || null,
      };

      if (editingShowtime) {
        return updateAdminShowtime(editingShowtime.id, payload);
      }
      return createAdminShowtime(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-showtimes'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      setModalOpen(false);
      setFormError(null);
    },
    onError: (err: unknown) =>
      setFormError(extractApiErrorMessage(err, 'Không thể lưu suất chiếu.')),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelAdminShowtime(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-showtimes'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      setCancelError(null);
      setConfirmCancel(null);
    },
    onError: (err: unknown) => {
      const msg = extractApiErrorMessage(err, 'Không thể hủy suất chiếu này.');
      if (msg.toLowerCase().includes('issued tickets')) {
        setCancelError('Không thể hủy suất chiếu đã có vé phát hành.');
      } else {
        setCancelError(msg);
      }
    },
  });

  return (
    <AdminLayout
      title="Quản lý Suất chiếu"
      subtitle="Lập lịch chiếu phim theo phòng, tự động kiểm tra trùng giờ và điều chỉnh giá vé cơ bản."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/cinemas"
            className="inline-flex items-center gap-2 rounded-btn border border-cinema-border bg-cinema-cardElevated px-4 py-2.5 text-xs font-bold text-white hover:border-brand"
          >
            <Armchair className="h-4 w-4" />
            Phòng & sơ đồ ghế
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-btn bg-brand px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand/90"
          >
            <Plus className="h-4 w-4" />
            Tạo suất chiếu
          </button>
        </div>
      }
    >
      {/* Filters */}
      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select
          value={filterMovieId}
          onChange={(e) => setFilterMovieId(e.target.value)}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả phim</option>
          {movies.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
        <select
          value={filterCinemaId}
          onChange={(e) => setFilterCinemaId(e.target.value)}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả cụm rạp</option>
          {cinemas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-xl border border-cinema-border bg-cinema-dark/80 px-3.5 py-2.5 text-sm text-white"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="scheduled">Đang mở (scheduled)</option>
          <option value="cancelled">Đã hủy (cancelled)</option>
          <option value="completed">Hoàn tất (completed)</option>
        </select>
      </section>

      {/* Table */}
      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-brand mr-2.5" />
            <span className="text-sm text-cinema-muted">Đang tải danh sách suất chiếu...</span>
          </div>
        ) : showtimes.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <CalendarClock className="mx-auto h-9 w-9 text-cinema-subtle" />
            <p className="text-sm text-cinema-muted">Không có suất chiếu phù hợp bộ lọc.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-cinema-border text-xs uppercase text-cinema-subtle">
                <tr>
                  <th className="py-3 pr-4">Phim</th>
                  <th className="py-3 pr-4">Rạp · Phòng</th>
                  <th className="py-3 pr-4">Bắt đầu — Kết thúc</th>
                  <th className="py-3 pr-4">Giá vé</th>
                  <th className="py-3 pr-4">Đã bán</th>
                  <th className="py-3 pr-4">Trạng thái</th>
                  <th className="py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cinema-border/60">
                {showtimes.map((st) => (
                  <tr key={st.id}>
                    <td className="py-3.5 pr-4 font-bold text-white">{st.movie_title}</td>
                    <td className="py-3.5 pr-4 text-xs text-cinema-muted">
                      {st.cinema_name} · {st.hall_name}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-cinema-muted whitespace-nowrap">
                      <span className="text-white font-semibold">{formatVietnamDateTime(st.start_at)}</span>
                      <br />
                      đến {formatVietnamDateTime(st.end_at)}
                    </td>
                    <td className="py-3.5 pr-4 text-xs font-bold text-accent-gold whitespace-nowrap">
                      {formatCurrencyVND(st.base_price)}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-white">
                      {st.sold_seats} / {st.capacity}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          SHOWTIME_BADGE[st.status] || SHOWTIME_BADGE.completed
                        }`}
                      >
                        {st.status}
                      </span>
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(st)}
                        className="inline-flex items-center gap-1 rounded-btn border border-cinema-border bg-cinema-cardElevated px-3 py-1.5 text-xs font-semibold text-white hover:border-brand"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
                      </button>
                      {st.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelError(null);
                            setConfirmCancel(st);
                          }}
                          className="inline-flex items-center gap-1 rounded-btn border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Hủy suất
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create/Edit Showtime Modal */}
      <AdminModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingShowtime ? 'Cập nhật suất chiếu' : 'Tạo suất chiếu mới'}
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand/90 disabled:opacity-60"
            >
              {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Lưu suất chiếu
            </button>
          </>
        }
      >
        {formError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-cinema-muted mb-1">Phim *</label>
            <select
              value={movieId}
              onChange={(e) => {
                const nextMovie = e.target.value;
                setMovieId(nextMovie);
                const autoEnd = computeEndParts(nextMovie, startParts);
                if (autoEnd) setEndParts(autoEnd);
              }}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
            >
              {movies.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.duration_minutes}p)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-cinema-muted mb-1">Phòng chiếu *</label>
            <select
              value={hallId}
              onChange={(e) => setHallId(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
            >
              {allHalls.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3 rounded-xl border border-cinema-border/70 bg-cinema-dark/50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Lịch chiếu (Giờ Việt Nam 24h · UTC+7)</span>
              {selectedMovie && (
                <button
                  type="button"
                  onClick={() => {
                    const autoEnd = computeEndParts(movieId, startParts);
                    if (autoEnd) {
                      setEndParts(autoEnd);
                      setFormError(null);
                    }
                  }}
                  className="rounded-lg border border-brand/40 bg-brand/15 px-2.5 py-1 text-[11px] font-semibold text-brand hover:bg-brand/25 transition"
                >
                  Tự tính (+15p dọn phòng)
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-cinema-muted mb-1">Giờ bắt đầu *</label>
              <div className="grid grid-cols-12 gap-2">
                <input
                  type="date"
                  aria-label="Ngày bắt đầu"
                  value={startParts.date}
                  onChange={(e) => {
                    const nextStart = { ...startParts, date: e.target.value };
                    setStartParts(nextStart);
                    const autoEnd = computeEndParts(movieId, nextStart);
                    if (autoEnd) setEndParts(autoEnd);
                  }}
                  className="col-span-6 rounded-xl border border-cinema-border bg-cinema-dark px-3 py-2 text-xs text-white"
                />
                <select
                  aria-label="Giờ bắt đầu (24h)"
                  value={startParts.hour}
                  onChange={(e) => {
                    const nextStart = { ...startParts, hour: e.target.value };
                    setStartParts(nextStart);
                    const autoEnd = computeEndParts(movieId, nextStart);
                    if (autoEnd) setEndParts(autoEnd);
                  }}
                  className="col-span-3 rounded-xl border border-cinema-border bg-cinema-dark px-2 py-2 text-xs text-white"
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h}h
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Phút bắt đầu"
                  value={startParts.minute}
                  onChange={(e) => {
                    const nextStart = { ...startParts, minute: e.target.value };
                    setStartParts(nextStart);
                    const autoEnd = computeEndParts(movieId, nextStart);
                    if (autoEnd) setEndParts(autoEnd);
                  }}
                  className="col-span-3 rounded-xl border border-cinema-border bg-cinema-dark px-2 py-2 text-xs text-white"
                >
                  {MINUTES.map((m) => (
                    <option key={m} value={m}>
                      {m}p
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-cinema-muted mb-1">Giờ kết thúc *</label>
              <div className="grid grid-cols-12 gap-2">
                <input
                  type="date"
                  aria-label="Ngày kết thúc"
                  value={endParts.date}
                  onChange={(e) => setEndParts({ ...endParts, date: e.target.value })}
                  className="col-span-6 rounded-xl border border-cinema-border bg-cinema-dark px-3 py-2 text-xs text-white"
                />
                <select
                  aria-label="Giờ kết thúc (24h)"
                  value={endParts.hour}
                  onChange={(e) => setEndParts({ ...endParts, hour: e.target.value })}
                  className="col-span-3 rounded-xl border border-cinema-border bg-cinema-dark px-2 py-2 text-xs text-white"
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h}h
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Phút kết thúc"
                  value={endParts.minute}
                  onChange={(e) => setEndParts({ ...endParts, minute: e.target.value })}
                  className="col-span-3 rounded-xl border border-cinema-border bg-cinema-dark px-2 py-2 text-xs text-white"
                >
                  {MINUTES.map((m) => (
                    <option key={m} value={m}>
                      {m}p
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {durationSummary && (
              <p
                className={`text-[11px] font-medium ${
                  durationSummary.valid ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {durationSummary.startLabel} → {durationSummary.endLabel} ({durationSummary.diffMinutes} phút
                {durationSummary.required > 0
                  ? ` · Phim ${durationSummary.required} phút${
                      durationSummary.diffMinutes >= durationSummary.required
                        ? ` + ${durationSummary.diffMinutes - durationSummary.required} phút dọn phòng`
                        : ' — chưa đủ thời lượng phim'
                    }`
                  : ''}
                )
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-cinema-muted mb-1">Giá vé cơ bản (VNĐ)</label>
              <input
                type="number"
                min={0}
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-cinema-muted mb-1">Ngôn ngữ / Phụ đề</label>
              <input
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
          </div>
        </div>
      </AdminModal>

      {/* Cancel Confirm */}
      <AdminModal
        isOpen={Boolean(confirmCancel)}
        onClose={() => {
          setConfirmCancel(null);
          setCancelError(null);
        }}
        title="Xác nhận hủy suất chiếu"
        maxWidthClass="max-w-md"
        footer={
          confirmCancel && (
            <>
              <button
                type="button"
                onClick={() => {
                  setConfirmCancel(null);
                  setCancelError(null);
                }}
                className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate(confirmCancel.id)}
                className="rounded-btn bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60"
              >
                Xác nhận hủy
              </button>
            </>
          )
        }
      >
        {cancelError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{cancelError}</span>
          </div>
        )}
        {confirmCancel && (
          <p className="text-sm text-cinema-muted">
            Hủy suất chiếu <strong className="text-white">{confirmCancel.movie_title}</strong> lúc{' '}
            {formatVietnamDateTime(confirmCancel.start_at)}?
          </p>
        )}
      </AdminModal>
    </AdminLayout>
  );
};

export default AdminShowtimesPage;
