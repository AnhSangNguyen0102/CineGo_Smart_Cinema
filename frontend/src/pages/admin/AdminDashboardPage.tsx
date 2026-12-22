import React, { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  DollarSign,
  Ticket,
  ShoppingBag,
  Users,
  Filter,
  Loader2,
  AlertCircle,
  Trophy,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  getAdminDashboard,
  listAdminCinemas,
  listAdminMovies,
  AdminDashboardResponse,
} from '../../api/admin';
import { formatCurrencyVND, formatVietnamDateTime } from '../../utils/formatters';

export const AdminDashboardPage: React.FC = () => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [movieId, setMovieId] = useState('');
  const [cinemaId, setCinemaId] = useState('');

  const dateRangeError = useMemo(() => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return 'Ngày bắt đầu không thể lớn hơn ngày kết thúc.';
    }
    return null;
  }, [dateFrom, dateTo]);

  const { data: moviesData } = useQuery({
    queryKey: ['admin-movies-filter'],
    queryFn: () => listAdminMovies({ page: 1, page_size: 100 }),
  });

  const { data: cinemas = [] } = useQuery({
    queryKey: ['admin-cinemas-filter'],
    queryFn: listAdminCinemas,
  });

  const {
    data: dashboard,
    isLoading,
    isError,
    refetch,
  } = useQuery<AdminDashboardResponse>({
    queryKey: ['admin-dashboard', dateFrom, dateTo, movieId, cinemaId],
    queryFn: () =>
      getAdminDashboard({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        movie_id: movieId || undefined,
        cinema_id: cinemaId || undefined,
      }),
    enabled: !dateRangeError,
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setMovieId('');
    setCinemaId('');
  };

  return (
    <AdminLayout
      title="Tổng quan Kinh doanh (Dashboard)"
      subtitle="Theo dõi doanh thu, lượng vé bán, tỷ lệ lấp đầy phòng chiếu và hiệu suất từng phim."
      actions={
        <button
          type="button"
          onClick={() => refetch()}
          className="rounded-btn border border-cinema-border bg-cinema-cardElevated px-4 py-2 text-xs font-bold text-white hover:border-brand transition"
        >
          Làm mới số liệu
        </button>
      }
    >
      {/* Filters Bar */}
      <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Filter className="h-4 w-4 text-brand" />
            Bộ lọc báo cáo
          </h2>
          {(dateFrom || dateTo || movieId || cinemaId) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-accent-gold hover:underline"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label htmlFor="dash-date-from" className="block text-xs font-semibold text-cinema-muted mb-1">
              Từ ngày
            </label>
            <input
              id="dash-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 px-3 py-2 text-sm text-white focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="dash-date-to" className="block text-xs font-semibold text-cinema-muted mb-1">
              Đến ngày
            </label>
            <input
              id="dash-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 px-3 py-2 text-sm text-white focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="dash-movie" className="block text-xs font-semibold text-cinema-muted mb-1">
              Phim
            </label>
            <select
              id="dash-movie"
              value={movieId}
              onChange={(e) => setMovieId(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 px-3 py-2 text-sm text-white focus:border-brand focus:outline-none"
            >
              <option value="">Tất cả phim</option>
              {(moviesData?.items || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dash-cinema" className="block text-xs font-semibold text-cinema-muted mb-1">
              Cụm rạp
            </label>
            <select
              id="dash-cinema"
              value={cinemaId}
              onChange={(e) => setCinemaId(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark/80 px-3 py-2 text-sm text-white focus:border-brand focus:outline-none"
            >
              <option value="">Tất cả cụm rạp</option>
              {cinemas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {dateRangeError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{dateRangeError}</span>
          </div>
        )}
      </section>

      {isLoading ? (
        <div className="flex items-center justify-center py-20 rounded-2xl border border-cinema-border bg-cinema-surface/75">
          <Loader2 className="h-6 w-6 animate-spin text-brand mr-2.5" />
          <span className="text-sm text-cinema-muted">Đang tổng hợp số liệu thống kê...</span>
        </div>
      ) : dateRangeError && !dashboard ? (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 text-center space-y-2">
          <AlertCircle className="mx-auto h-7 w-7 text-amber-400" />
          <p className="text-sm font-semibold text-amber-100">{dateRangeError}</p>
          <p className="text-xs text-amber-200/80">
            Vui lòng điều chỉnh lại khoảng ngày để xem thống kê Dashboard.
          </p>
        </div>
      ) : isError || !dashboard ? (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center space-y-3">
          <p className="text-sm text-red-200">Không thể tải dữ liệu Dashboard.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white"
          >
            Thử lại
          </button>
        </div>
      ) : (
        <>
          {/* 4 KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-5 space-y-2">
              <div className="flex items-center justify-between text-cinema-muted">
                <span className="text-xs font-semibold uppercase tracking-wider">Tổng doanh thu</span>
                <DollarSign className="h-4 w-4 text-accent-gold" />
              </div>
              <p className="text-2xl font-extrabold text-white">
                {formatCurrencyVND(dashboard.revenue)}
              </p>
              <p className="text-xs text-cinema-subtle">Tổng thu từ đơn đã thanh toán</p>
            </div>

            <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-5 space-y-2">
              <div className="flex items-center justify-between text-cinema-muted">
                <span className="text-xs font-semibold uppercase tracking-wider">Vé đã bán</span>
                <Ticket className="h-4 w-4 text-brand" />
              </div>
              <p className="text-2xl font-extrabold text-white">
                {dashboard.tickets_sold.toLocaleString('vi-VN')}
              </p>
              <p className="text-xs text-cinema-subtle">Trạng thái issued / checked_in</p>
            </div>

            <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-5 space-y-2">
              <div className="flex items-center justify-between text-cinema-muted">
                <span className="text-xs font-semibold uppercase tracking-wider">Đơn thành công</span>
                <ShoppingBag className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-extrabold text-white">
                {dashboard.paid_orders.toLocaleString('vi-VN')}
              </p>
              <p className="text-xs text-cinema-subtle">Đã xác nhận thanh toán</p>
            </div>

            <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-5 space-y-2">
              <div className="flex items-center justify-between text-cinema-muted">
                <span className="text-xs font-semibold uppercase tracking-wider">Tỷ lệ lấp đầy</span>
                <Users className="h-4 w-4 text-sky-400" />
              </div>
              <p className="text-2xl font-extrabold text-white">
                {Number(dashboard.occupancy_rate).toFixed(1)}%
              </p>
              <p className="text-xs text-cinema-subtle">Trung bình trên tổng sức chứa</p>
            </div>
          </section>

          {/* Chart + Top Movies */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-8 rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-brand" />
                  Doanh thu theo ngày
                </h2>
                <span className="text-xs text-cinema-muted">
                  {dashboard.revenue_by_day.length} ngày có giao dịch
                </span>
              </div>

              {dashboard.revenue_by_day.length === 0 ? (
                <div className="h-64 flex items-center justify-center rounded-xl border border-dashed border-cinema-border text-sm text-cinema-muted">
                  Chưa có dữ liệu doanh thu trong khoảng thời gian đã chọn.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dashboard.revenue_by_day}>
                      <defs>
                        <linearGradient id="cinegoRevGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#E50914" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#E50914" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#262D4A" />
                      <XAxis dataKey="date" stroke="#9BA3B8" fontSize={12} />
                      <YAxis
                        stroke="#9BA3B8"
                        fontSize={12}
                        tickFormatter={(val) => `${Math.round(Number(val) / 1000)}k`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#181C2E',
                          borderColor: '#262D4A',
                          borderRadius: '12px',
                          color: '#F4F5F7',
                        }}
                        formatter={(value: number | string) => [formatCurrencyVND(value), 'Doanh thu']}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#E50914"
                        strokeWidth={2.5}
                        fill="url(#cinegoRevGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="xl:col-span-4 rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6 space-y-4">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Trophy className="h-4 w-4 text-accent-gold" />
                Top phim doanh thu cao
              </h2>

              {dashboard.top_movies.length === 0 ? (
                <p className="text-sm text-cinema-muted py-6">Chưa có dữ liệu phim bán vé.</p>
              ) : (
                <div className="space-y-3">
                  {dashboard.top_movies.map((m, idx) => (
                    <div
                      key={m.movie_id}
                      className="rounded-xl border border-cinema-border/70 bg-cinema-dark/65 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-brand/20 text-[11px] font-extrabold text-brand">
                            {idx + 1}
                          </span>
                          <p className="truncate text-sm font-bold text-white">{m.movie_title}</p>
                        </div>
                        <p className="mt-1 text-xs text-cinema-muted">
                          {m.tickets_sold} vé đã bán
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-extrabold text-accent-gold">
                        {formatCurrencyVND(m.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Showtime Occupancy Table */}
          <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6 space-y-4">
            <h2 className="text-base font-bold text-white">Công suất lấp đầy theo suất chiếu</h2>

            {dashboard.showtime_occupancy.length === 0 ? (
              <p className="text-sm text-cinema-muted">Chưa có suất chiếu nào phù hợp bộ lọc.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-cinema-border text-xs uppercase text-cinema-subtle">
                    <tr>
                      <th className="py-2.5 pr-4">Phim</th>
                      <th className="py-2.5 pr-4">Rạp · Phòng</th>
                      <th className="py-2.5 pr-4">Giờ chiếu</th>
                      <th className="py-2.5 pr-4">Đã bán / Sức chứa</th>
                      <th className="py-2.5">Tỷ lệ lấp đầy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cinema-border/60">
                    {dashboard.showtime_occupancy.map((row) => {
                      const pct = Math.min(100, Math.max(0, Number(row.occupancy_rate)));
                      return (
                        <tr key={row.showtime_id}>
                          <td className="py-3 pr-4 font-semibold text-white">{row.movie_title}</td>
                          <td className="py-3 pr-4 text-xs text-cinema-muted">
                            {row.cinema_name} · {row.hall_name}
                          </td>
                          <td className="py-3 pr-4 text-xs text-cinema-muted whitespace-nowrap">
                            {formatVietnamDateTime(row.start_at)}
                          </td>
                          <td className="py-3 pr-4 text-xs font-semibold text-white">
                            {row.tickets_sold} / {row.capacity}
                          </td>
                          <td className="py-3 w-48">
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 rounded-full bg-cinema-dark overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-brand"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-xs font-bold text-white w-12 text-right">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </AdminLayout>
  );
};

export default AdminDashboardPage;
