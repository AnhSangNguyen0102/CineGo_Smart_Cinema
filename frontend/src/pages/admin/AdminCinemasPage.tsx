import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Building2,
  DoorOpen,
  Armchair,
  Pencil,
  Loader2,
  AlertCircle,
  Grid,
  X,
  RotateCcw,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminModal from '../../components/admin/AdminModal';
import {
  listAdminCinemas,
  createAdminCinema,
  updateAdminCinema,
  createAdminHall,
  updateAdminHall,
  updateAdminHallStatus,
  listAdminHallSeats,
  createAdminHallSeatLayout,
  updateAdminSeat,
  AdminCinemaWithHalls,
  AdminHall,
  AdminSeat,
} from '../../api/admin';
import { extractApiErrorMessage } from '../../api/client';
import { formatCurrencyVND } from '../../utils/formatters';
import { extractApiErrorMessage } from '../../utils/errors';

const SEAT_TYPE_BADGE: Record<AdminSeat['seat_type'], string> = {
  standard: 'border-slate-500/60 bg-slate-800/80 text-slate-200',
  vip: 'border-amber-500/70 bg-amber-500/20 text-amber-200',
  couple: 'border-pink-500/70 bg-pink-500/20 text-pink-200',
  accessible: 'border-sky-500/70 bg-sky-500/20 text-sky-200',
};

const getRowLabel = (index: number): string => {
  let value = index + 1;
  let label = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
};

const generateSeatLayout = (
  hall: AdminHall,
  options: {
    vipFromRow: string;
    vipModifier: number;
    coupleLastRow: boolean;
    coupleModifier: number;
  }
): AdminSeat[] => {
  const generated: AdminSeat[] = [];
  const totalRows = Math.min(26, hall.rows_count);
  const vipFromRow = options.vipFromRow.trim().toUpperCase() || 'Z';

  for (let rowIndex = 0; rowIndex < totalRows; rowIndex++) {
    const rowLabel = getRowLabel(rowIndex);
    const isLast = rowIndex === totalRows - 1;
    const isVip = rowLabel >= vipFromRow;
    let seatType: AdminSeat['seat_type'] = 'standard';
    let modifier = 0;

    if (options.coupleLastRow && isLast) {
      seatType = 'couple';
      modifier = options.coupleModifier;
    } else if (isVip) {
      seatType = 'vip';
      modifier = options.vipModifier;
    }

    for (let seatNumber = 1; seatNumber <= hall.columns_count; seatNumber++) {
      generated.push({
        id: `draft-${hall.id}-${rowLabel}-${seatNumber}`,
        hall_id: hall.id,
        row_label: rowLabel,
        seat_number: seatNumber,
        seat_type: seatType,
        price_modifier: modifier,
        status: 'active',
      });
    }
  }

  return generated;
};

export const AdminCinemasPage: React.FC = () => {
  const queryClient = useQueryClient();

  const [selectedCinemaId, setSelectedCinemaId] = useState<string | null>(null);
  const [selectedHallId, setSelectedHallId] = useState<string | null>(null);

  // Cinema modal
  const [cinemaModal, setCinemaModal] = useState(false);
  const [editingCinema, setEditingCinema] = useState<AdminCinemaWithHalls | null>(null);
  const [cinemaName, setCinemaName] = useState('');
  const [cinemaAddress, setCinemaAddress] = useState('');
  const [cinemaStatus, setCinemaStatus] = useState<'active' | 'inactive'>('active');

  // Hall modal
  const [hallModal, setHallModal] = useState(false);
  const [editingHall, setEditingHall] = useState<AdminHall | null>(null);
  const [hallName, setHallName] = useState('');
  const [hallType, setHallType] = useState('Standard 2D');
  const [hallRows, setHallRows] = useState('6');
  const [hallCols, setHallCols] = useState('8');

  // Seat layout editor
  const [layoutEditing, setLayoutEditing] = useState(false);
  const [layoutDraft, setLayoutDraft] = useState<AdminSeat[]>([]);
  const [showAutoGenerateOptions, setShowAutoGenerateOptions] = useState(false);

  // Bulk generator config (when hall has 0 seats)
  const [vipFromRow, setVipFromRow] = useState('D');
  const [vipModifier, setVipModifier] = useState('25000');
  const [coupleLastRow, setCoupleLastRow] = useState(true);
  const [coupleModifier, setCoupleModifier] = useState('50000');

  // Seat inspector
  const [selectedSeat, setSelectedSeat] = useState<AdminSeat | null>(null);
  const [seatTypeEdit, setSeatTypeEdit] = useState<AdminSeat['seat_type']>('standard');
  const [seatModEdit, setSeatModEdit] = useState('0');
  const [seatStatusEdit, setSeatStatusEdit] = useState<'active' | 'inactive'>('active');

  const [actionError, setActionError] = useState<string | null>(null);
  const [cinemaError, setCinemaError] = useState<string | null>(null);
  const [hallError, setHallError] = useState<string | null>(null);

  const { data: cinemas = [], isLoading } = useQuery<AdminCinemaWithHalls[]>({
    queryKey: ['admin-cinemas'],
    queryFn: listAdminCinemas,
  });

  const activeCinema = useMemo(
    () => cinemas.find((c) => c.id === selectedCinemaId) || cinemas[0] || null,
    [cinemas, selectedCinemaId]
  );

  const activeHall: AdminHall | null = useMemo(() => {
    if (!activeCinema) return null;
    return activeCinema.halls.find((h) => h.id === selectedHallId) || activeCinema.halls[0] || null;
  }, [activeCinema, selectedHallId]);

  const { data: seats = [], isLoading: isSeatsLoading } = useQuery<AdminSeat[]>({
    queryKey: ['admin-hall-seats', activeHall?.id],
    queryFn: () => listAdminHallSeats(activeHall!.id),
    enabled: Boolean(activeHall?.id),
  });

  const seatRows = useMemo(() => {
    const grouped = new Map<string, AdminSeat[]>();
    const visibleRows = activeHall
      ? new Set(Array.from({ length: activeHall.rows_count }, (_, index) => getRowLabel(index)))
      : null;
    seats
      .filter(
        (seat) =>
          !activeHall ||
          (visibleRows?.has(seat.row_label) === true && seat.seat_number <= activeHall.columns_count)
      )
      .forEach((s) => {
        if (!grouped.has(s.row_label)) grouped.set(s.row_label, []);
        grouped.get(s.row_label)!.push(s);
      });
    return Array.from(grouped.entries()).map(([row, rowSeats]) => ({
      row,
      seats: rowSeats.sort((a, b) => a.seat_number - b.seat_number),
    }));
  }, [activeHall, seats]);

  const cinemaMutation = useMutation({
    mutationFn: async () => {
      if (!cinemaName.trim() || !cinemaAddress.trim()) {
        throw new Error('Tên rạp và địa chỉ không được để trống.');
      }
      if (editingCinema) {
        return updateAdminCinema(editingCinema.id, {
          name: cinemaName.trim(),
          address: cinemaAddress.trim(),
          status: cinemaStatus,
        });
      }
      return createAdminCinema({ name: cinemaName.trim(), address: cinemaAddress.trim() });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-cinemas'] });
      setCinemaModal(false);
      setCinemaError(null);
      setActionError(null);
    },
    onError: (err: unknown) => setCinemaError(extractApiErrorMessage(err, 'Lỗi lưu rạp.')),
  });

  const hallMutation = useMutation({
    mutationFn: async () => {
      if (!hallName.trim() || !hallType.trim()) {
        throw new Error('Tên phòng và loại phòng không được để trống.');
      }
      const rows = Number(hallRows);
      const columns = Number(hallCols);
      if (!Number.isInteger(rows) || rows < 1 || rows > 26) {
        throw new Error('Số hàng phải từ 1 đến 26.');
      }
      if (!Number.isInteger(columns) || columns < 1 || columns > 40) {
        throw new Error('Số cột phải từ 1 đến 40.');
      }
      if (editingHall) {
        return updateAdminHall(editingHall.id, {
          name: hallName.trim(),
          hall_type: hallType.trim(),
          rows_count: rows,
          columns_count: columns,
        });
      }
      if (!activeCinema) throw new Error('Chưa chọn cụm rạp.');
      return createAdminHall({
        cinema_id: activeCinema.id,
        name: hallName.trim(),
        hall_type: hallType.trim() || 'Standard 2D',
        rows_count: rows,
        columns_count: columns,
      });
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['admin-cinemas'] });
      queryClient.invalidateQueries({ queryKey: ['admin-hall-seats', created.id] });
      if (!editingHall) setSelectedHallId(created.id);
      setHallModal(false);
      setEditingHall(null);
      setLayoutEditing(false);
      setLayoutDraft([]);
      setShowAutoGenerateOptions(false);
      setSelectedSeat(null);
      setHallError(null);
      setActionError(null);
    },
    onError: (err: unknown) => setHallError(extractApiErrorMessage(err, 'Lỗi lưu phòng.')),
  });

  const hallStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'inactive' }) =>
      updateAdminHallStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-cinemas'] });
      setActionError(null);
    },
    onError: (err: unknown) =>
      setActionError(extractApiErrorMessage(err, 'Không thể đổi trạng thái phòng chiếu.')),
  });

  const bulkSeatMutation = useMutation({
    mutationFn: async () => {
      if (!activeHall) return;
      const generated = generateSeatLayout(activeHall, {
        vipFromRow,
        vipModifier: Number(vipModifier) || 0,
        coupleLastRow,
        coupleModifier: Number(coupleModifier) || 0,
      }).map(({ row_label, seat_number, seat_type, price_modifier }) => ({
        row_label,
        seat_number,
        seat_type,
        price_modifier,
      }));
      return createAdminHallSeatLayout(activeHall.id, generated);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-hall-seats', activeHall?.id] });
      setActionError(null);
    },
    onError: (err: unknown) =>
      setActionError(extractApiErrorMessage(err, 'Không thể khởi tạo sơ đồ ghế.')),
  });

  const layoutMutation = useMutation({
    mutationFn: async () => {
      if (!activeHall) throw new Error('Chưa chọn phòng chiếu.');
      const updatedSeats = layoutDraft
        .filter((seat) => seat.status === 'active')
        .map((seat) => ({
          row_label: seat.row_label,
          seat_number: seat.seat_number,
          seat_type: seat.seat_type,
          price_modifier: seat.price_modifier,
        }));
      return createAdminHallSeatLayout(activeHall.id, updatedSeats, {
        rows_count: activeHall.rows_count,
        columns_count: activeHall.columns_count,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-hall-seats', activeHall?.id] });
      queryClient.invalidateQueries({ queryKey: ['admin-cinemas'] });
      setLayoutEditing(false);
      setSelectedSeat(null);
      setActionError(null);
    },
    onError: (err: unknown) =>
      setActionError(extractApiErrorMessage(err, 'Không thể cập nhật sơ đồ ghế.')),
  });

  const seatUpdateMutation = useMutation({
    mutationFn: async () => {
      if (!selectedSeat) return;
      return updateAdminSeat(selectedSeat.id, {
        seat_type: seatTypeEdit,
        price_modifier: Number(seatModEdit) || 0,
        status: seatStatusEdit,
      });
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-hall-seats', activeHall?.id] });
      if (updated) setSelectedSeat(updated);
      setActionError(null);
    },
    onError: (err: unknown) =>
      setActionError(extractApiErrorMessage(err, 'Không thể cập nhật ghế đang có vé/giữ chỗ.')),
  });

  const openSeatInspector = (seat: AdminSeat) => {
    setSelectedSeat(seat);
    setSeatTypeEdit(seat.seat_type);
    setSeatModEdit(String(seat.price_modifier));
    setSeatStatusEdit(seat.status);
    setActionError(null);
  };

  return (
    <AdminLayout
      title="Rạp chiếu, Phòng & Sơ đồ Ghế"
      subtitle="Quản lý cụm rạp, phòng chiếu (2D/IMAX) và cấu hình từng ghế theo hàng."
      actions={
        <button
          type="button"
          onClick={() => {
            setEditingCinema(null);
            setCinemaName('');
            setCinemaAddress('');
            setCinemaStatus('active');
            setCinemaError(null);
            setCinemaModal(true);
            setActionError(null);
          }}
          className="inline-flex items-center gap-2 rounded-btn bg-brand px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand/90"
        >
          <Plus className="h-4 w-4" />
          Thêm cụm rạp
        </button>
      }
    >
      {actionError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200">
          <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-16 rounded-2xl border border-cinema-border bg-cinema-surface/80">
          <Loader2 className="h-6 w-6 animate-spin text-brand mr-2.5" />
          <span className="text-sm text-cinema-muted">Đang tải danh sách rạp...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left column: Cinemas & Halls */}
          <div className="xl:col-span-5 space-y-5">
            <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-5 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-brand" />
                Cụm rạp ({cinemas.length})
              </h2>
              <div className="space-y-2.5">
                {cinemas.map((c) => {
                  const selected = activeCinema?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        setSelectedCinemaId(c.id);
                        setSelectedHallId(c.halls[0]?.id || null);
                        setSelectedSeat(null);
                        setLayoutEditing(false);
                        setLayoutDraft([]);
                      }}
                      className={`cursor-pointer rounded-xl border p-3.5 transition ${
                        selected
                          ? 'border-brand bg-brand/10'
                          : 'border-cinema-border bg-cinema-dark/60 hover:border-cinema-muted/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-white text-sm">{c.name}</p>
                          <p className="text-xs text-cinema-muted mt-0.5">{c.address}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingCinema(c);
                            setCinemaName(c.name);
                            setCinemaAddress(c.address);
                            setCinemaStatus(c.status === 'inactive' ? 'inactive' : 'active');
                            setCinemaError(null);
                            setCinemaModal(true);
                          }}
                          className="rounded-lg border border-cinema-border p-1.5 text-cinema-muted hover:text-white"
                          aria-label={`Sửa ${c.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-[11px]">
                        <span className="rounded bg-cinema-cardElevated px-2 py-0.5 text-cinema-muted">
                          {c.halls.length} phòng chiếu
                        </span>
                        <span
                          className={
                            c.status === 'active' ? 'text-emerald-400 font-semibold' : 'text-slate-400'
                          }
                        >
                          {c.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {activeCinema && (
              <div className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <DoorOpen className="h-4 w-4 text-accent-gold" />
                    Phòng chiếu tại {activeCinema.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingHall(null);
                      setLayoutEditing(false);
                      setLayoutDraft([]);
                      setHallName('');
                      setHallType('Standard 2D');
                      setHallRows('6');
                      setHallCols('8');
                      setHallError(null);
                      setHallModal(true);
                      setActionError(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-btn bg-cinema-cardElevated border border-cinema-border px-2.5 py-1.5 text-xs font-bold text-white hover:border-brand"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm phòng
                  </button>
                </div>

                {activeCinema.halls.length === 0 ? (
                  <p className="text-xs text-cinema-muted py-4">Rạp chưa có phòng chiếu nào.</p>
                ) : (
                  <div className="space-y-2">
                    {activeCinema.halls.map((h) => {
                      const isSel = activeHall?.id === h.id;
                      return (
                        <div
                          key={h.id}
                          onClick={() => {
                            setSelectedHallId(h.id);
                            setSelectedSeat(null);
                            setLayoutEditing(false);
                            setLayoutDraft([]);
                          }}
                          className={`relative min-h-20 cursor-pointer rounded-xl border p-3 pr-20 transition ${
                            isSel
                              ? 'border-accent-gold bg-accent-gold/10'
                              : 'border-cinema-border bg-cinema-dark/60 hover:border-cinema-muted/50'
                          }`}
                        >
                          <div>
                            <p className="text-sm font-bold text-white">
                              {h.name} · <span className="text-xs font-normal text-cinema-muted">{h.hall_type}</span>
                            </p>
                            <p className="text-xs text-cinema-subtle">
                              {h.rows_count} hàng × {h.columns_count} cột
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedHallId(h.id);
                              setLayoutEditing(false);
                              setLayoutDraft([]);
                              setEditingHall(h);
                              setHallName(h.name);
                              setHallType(h.hall_type);
                              setHallRows(String(h.rows_count));
                              setHallCols(String(h.columns_count));
                              setHallError(null);
                              setHallModal(true);
                              setActionError(null);
                            }}
                            className="absolute right-3 top-3 rounded-lg border border-cinema-border p-1.5 text-cinema-muted hover:text-white"
                            aria-label={`Sửa thông tin ${h.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              hallStatusMutation.mutate({
                                id: h.id,
                                status: h.status === 'active' ? 'inactive' : 'active',
                              });
                            }}
                            className={`absolute bottom-3 right-3 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              h.status === 'active'
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-slate-500/40 bg-slate-500/15 text-slate-300'
                            }`}
                          >
                            {h.status}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right column: Seat Layout Editor */}
          <div className="xl:col-span-7 rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cinema-border pb-4">
              <div>
                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Armchair className="h-4 w-4 text-brand" />
                  Sơ đồ ghế {activeHall ? `— ${activeHall.name}` : ''}
                </h2>
                <p className="text-xs text-cinema-muted mt-0.5">
                  Chỉnh vị trí ghế trong sơ đồ hoặc nhấn ghế để thay đổi loại, phụ thu và trạng thái.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {seats.length > 0 && !isSeatsLoading && (
                  layoutEditing ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setLayoutEditing(false);
                          setShowAutoGenerateOptions(false);
                        }}
                        className="rounded-btn border border-cinema-border px-3 py-1.5 text-xs font-bold text-cinema-muted"
                      >
                        Hủy chỉnh sửa
                      </button>
                      <button
                        type="button"
                        disabled={layoutMutation.isPending}
                        onClick={() => layoutMutation.mutate()}
                        className="inline-flex items-center gap-1.5 rounded-btn bg-brand px-3 py-1.5 text-xs font-bold text-white"
                      >
                        {layoutMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Lưu sơ đồ
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLayoutDraft(seats.map((seat) => ({ ...seat })));
                        setLayoutEditing(true);
                        setShowAutoGenerateOptions(false);
                        setSelectedSeat(null);
                        setActionError(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-btn border border-cinema-border bg-cinema-cardElevated px-3 py-1.5 text-xs font-bold text-white hover:border-brand"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Chỉnh sửa sơ đồ
                    </button>
                  )
                )}
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded border px-2 py-0.5 border-slate-500/60 bg-slate-800/80 text-slate-200">Standard</span>
                  <span className="rounded border px-2 py-0.5 border-amber-500/70 bg-amber-500/20 text-amber-200">VIP</span>
                  <span className="rounded border px-2 py-0.5 border-pink-500/70 bg-pink-500/20 text-pink-200">Couple</span>
                  <span className="rounded border px-2 py-0.5 border-sky-500/70 bg-sky-500/20 text-sky-200">Accessible</span>
                </div>
              </div>
            </div>

            {!activeHall ? (
              <p className="text-sm text-cinema-muted py-10 text-center">
                Chọn hoặc tạo một phòng chiếu để cấu hình sơ đồ ghế.
              </p>
            ) : isSeatsLoading ? (
              <div className="flex items-center justify-center py-14">
                <Loader2 className="h-5 w-5 animate-spin text-brand mr-2" />
                <span className="text-sm text-cinema-muted">Đang tải sơ đồ ghế...</span>
              </div>
            ) : seats.length === 0 ? (
              <div className="rounded-xl border border-dashed border-cinema-border bg-cinema-dark/50 p-6 space-y-4">
                <div className="flex items-center gap-2 text-white font-bold text-sm">
                  <Grid className="h-4 w-4 text-accent-gold" />
                  Phòng chưa có sơ đồ ghế — Khởi tạo nhanh ({activeHall.rows_count}×{activeHall.columns_count})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-cinema-muted mb-1">Ghế VIP bắt đầu từ hàng</label>
                    <input
                      type="text"
                      maxLength={2}
                      value={vipFromRow}
                      onChange={(e) => setVipFromRow(e.target.value.toUpperCase())}
                      className="w-full rounded-lg border border-cinema-border bg-cinema-dark px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-cinema-muted mb-1">Phụ thu VIP (VNĐ)</label>
                    <input
                      type="number"
                      value={vipModifier}
                      onChange={(e) => setVipModifier(e.target.value)}
                      className="w-full rounded-lg border border-cinema-border bg-cinema-dark px-3 py-2 text-white"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="couple-last-row"
                      type="checkbox"
                      checked={coupleLastRow}
                      onChange={(e) => setCoupleLastRow(e.target.checked)}
                    />
                    <label htmlFor="couple-last-row" className="text-cinema-text">
                      Hàng cuối là ghế Couple
                    </label>
                  </div>
                  <div>
                    <label className="block text-cinema-muted mb-1">Phụ thu Couple (VNĐ)</label>
                    <input
                      type="number"
                      value={coupleModifier}
                      onChange={(e) => setCoupleModifier(e.target.value)}
                      className="w-full rounded-lg border border-cinema-border bg-cinema-dark px-3 py-2 text-white"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={bulkSeatMutation.isPending}
                  onClick={() => bulkSeatMutation.mutate()}
                  className="inline-flex items-center gap-2 rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand/90"
                >
                  {bulkSeatMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Tạo sơ đồ {activeHall.rows_count * activeHall.columns_count} ghế
                </button>
              </div>
            ) : layoutEditing ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-cinema-muted">
                    Nhấn vào một ô để thêm hoặc bỏ ghế. Ghế đang có vé/giữ chỗ không thể bị thay đổi.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAutoGenerateOptions((visible) => !visible)}
                    className="inline-flex items-center gap-1.5 rounded-btn border border-cinema-border bg-cinema-cardElevated px-3 py-1.5 text-xs font-bold text-white hover:border-brand"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Tạo lại tự động
                  </button>
                </div>
                {showAutoGenerateOptions && (
                  <div className="rounded-xl border border-cinema-border bg-cinema-dark/60 p-4 space-y-3">
                    <p className="text-xs text-cinema-muted">
                      Tạo bản nháp mới theo kích thước phòng. Sơ đồ hiện tại chỉ bị thay thế sau khi bạn lưu.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="mb-1 block text-cinema-muted">Ghế VIP bắt đầu từ hàng</label>
                        <input
                          type="text"
                          maxLength={2}
                          value={vipFromRow}
                          onChange={(e) => setVipFromRow(e.target.value.toUpperCase())}
                          className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-cinema-muted">Phụ thu VIP (VNĐ)</label>
                        <input
                          type="number"
                          min={0}
                          value={vipModifier}
                          onChange={(e) => setVipModifier(e.target.value)}
                          className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-white"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          id="regenerate-couple-last-row"
                          type="checkbox"
                          checked={coupleLastRow}
                          onChange={(e) => setCoupleLastRow(e.target.checked)}
                        />
                        <label htmlFor="regenerate-couple-last-row" className="text-cinema-text">
                          Hàng cuối là ghế Couple
                        </label>
                      </div>
                      <div>
                        <label className="mb-1 block text-cinema-muted">Phụ thu Couple (VNĐ)</label>
                        <input
                          type="number"
                          min={0}
                          value={coupleModifier}
                          onChange={(e) => setCoupleModifier(e.target.value)}
                          className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-white"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          if (!activeHall) return;
                          setLayoutDraft(
                            generateSeatLayout(activeHall, {
                              vipFromRow,
                              vipModifier: Number(vipModifier) || 0,
                              coupleLastRow,
                              coupleModifier: Number(coupleModifier) || 0,
                            })
                          );
                          setShowAutoGenerateOptions(false);
                          setActionError(null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-btn bg-brand px-3 py-1.5 text-xs font-bold text-white hover:bg-brand/90"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Tạo bản nháp
                      </button>
                    </div>
                  </div>
                )}
                <div className="rounded-lg bg-cinema-dark/80 py-1.5 text-center text-[11px] font-bold uppercase tracking-[0.25em] text-cinema-subtle border border-cinema-border/60">
                  Màn hình (Screen)
                </div>
                <div className="space-y-2 overflow-x-auto pb-2">
                  {Array.from({ length: activeHall.rows_count }, (_, rowIndex) => {
                    const row = getRowLabel(rowIndex);
                    return (
                      <div key={row} className="flex items-center gap-1.5">
                        <span className="w-6 text-xs font-bold text-cinema-muted">{row}</span>
                        <div className="flex gap-1.5">
                          {Array.from({ length: activeHall.columns_count }, (_, columnIndex) => {
                            const seatNumber = columnIndex + 1;
                            const seat = layoutDraft.find(
                              (item) => item.row_label === row && item.seat_number === seatNumber
                            );
                            const isActive = seat?.status === 'active';
                            return (
                              <button
                                key={seatNumber}
                                type="button"
                                onClick={() => {
                                  setLayoutDraft((current) => {
                                    const index = current.findIndex(
                                      (item) => item.row_label === row && item.seat_number === seatNumber
                                    );
                                    if (index >= 0) {
                                      return current.map((item, itemIndex) =>
                                        itemIndex === index
                                          ? { ...item, status: item.status === 'active' ? 'inactive' : 'active' }
                                          : item
                                      );
                                    }
                                    return [
                                      ...current,
                                      {
                                        id: `new-${row}-${seatNumber}`,
                                        hall_id: activeHall.id,
                                        row_label: row,
                                        seat_number: seatNumber,
                                        seat_type: 'standard',
                                        price_modifier: 0,
                                        status: 'active',
                                      },
                                    ];
                                  });
                                }}
                                className={`h-8 w-8 rounded-lg border text-[11px] font-bold transition ${
                                  isActive
                                    ? SEAT_TYPE_BADGE[seat.seat_type]
                                    : 'border-cinema-border bg-cinema-dark/60 text-cinema-subtle opacity-60'
                                }`}
                                aria-label={`${isActive ? 'Bỏ ghế' : 'Thêm ghế'} ${row}${seatNumber}`}
                                aria-pressed={isActive}
                              >
                                {seatNumber}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="rounded-lg bg-cinema-dark/80 py-1.5 text-center text-[11px] font-bold uppercase tracking-[0.25em] text-cinema-subtle border border-cinema-border/60">
                  Màn hình (Screen)
                </div>

                <div className="space-y-2 overflow-x-auto pb-2">
                  {seatRows.map(({ row, seats: rowSeats }) => (
                    <div key={row} className="flex items-center gap-1.5">
                      <span className="w-6 text-xs font-bold text-cinema-muted">{row}</span>
                      <div className="flex gap-1.5">
                        {rowSeats.map((s) => {
                          const isSelected = selectedSeat?.id === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => openSeatInspector(s)}
                              className={`h-8 w-8 rounded-lg border text-[11px] font-bold transition ${
                                s.status === 'inactive'
                                  ? 'border-red-500/40 bg-red-950/30 text-red-300 opacity-55 line-through'
                                  : SEAT_TYPE_BADGE[s.seat_type]
                              } ${isSelected ? 'ring-2 ring-white scale-105' : ''}`}
                              title={`${s.row_label}${s.seat_number} (${s.seat_type}, +${formatCurrencyVND(s.price_modifier)})`}
                            >
                              {s.seat_number}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {selectedSeat && (
                  <div className="rounded-xl border border-accent-gold/40 bg-cinema-dark/80 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-white">
                        Chỉnh sửa ghế {selectedSeat.row_label}
                        {selectedSeat.seat_number}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setSelectedSeat(null)}
                        className="text-cinema-muted hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="block text-cinema-muted mb-1">Loại ghế</label>
                        <select
                          value={seatTypeEdit}
                          onChange={(e) => setSeatTypeEdit(e.target.value as AdminSeat['seat_type'])}
                          className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-white"
                        >
                          <option value="standard">standard</option>
                          <option value="vip">vip</option>
                          <option value="couple">couple</option>
                          <option value="accessible">accessible</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-cinema-muted mb-1">Phụ thu (VNĐ)</label>
                        <input
                          type="number"
                          min={0}
                          value={seatModEdit}
                          onChange={(e) => setSeatModEdit(e.target.value)}
                          className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-cinema-muted mb-1">Trạng thái</label>
                        <select
                          value={seatStatusEdit}
                          onChange={(e) => setSeatStatusEdit(e.target.value as 'active' | 'inactive')}
                          className="w-full rounded-lg border border-cinema-border bg-cinema-surface px-3 py-2 text-white"
                        >
                          <option value="active">Hoạt động (active)</option>
                          <option value="inactive">Bảo trì (inactive)</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={seatUpdateMutation.isPending}
                        onClick={() => seatUpdateMutation.mutate()}
                        className="rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand/90"
                      >
                        Cập nhật ghế
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cinema Modal */}
      <AdminModal
        isOpen={cinemaModal}
        onClose={() => {
          setCinemaModal(false);
          setCinemaError(null);
        }}
        title={editingCinema ? 'Cập nhật cụm rạp' : 'Thêm cụm rạp mới'}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setCinemaModal(false);
                setCinemaError(null);
              }}
              className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={cinemaMutation.isPending}
              onClick={() => cinemaMutation.mutate()}
              className="rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand/90 disabled:opacity-60"
            >
              Lưu
            </button>
          </>
        }
      >
        {cinemaError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{cinemaError}</span>
          </div>
        )}
        <div className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-cinema-muted mb-1">Tên rạp *</label>
            <input
              type="text"
              value={cinemaName}
              onChange={(e) => setCinemaName(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-cinema-muted mb-1">Địa chỉ *</label>
            <input
              type="text"
              value={cinemaAddress}
              onChange={(e) => setCinemaAddress(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
            />
          </div>
          {editingCinema && (
            <div>
              <label className="block text-xs font-semibold text-cinema-muted mb-1">Trạng thái</label>
              <select
                value={cinemaStatus}
                onChange={(e) => setCinemaStatus(e.target.value as 'active' | 'inactive')}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              >
                <option value="active">active</option>
                <option value="inactive">inactive</option>
              </select>
            </div>
          )}
        </div>
      </AdminModal>

      {/* Hall Modal */}
      <AdminModal
        isOpen={hallModal}
        onClose={() => {
          setHallModal(false);
          setHallError(null);
        }}
        title={editingHall ? 'Chỉnh sửa phòng chiếu' : 'Thêm phòng chiếu mới'}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setHallModal(false);
                setHallError(null);
              }}
              className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={hallMutation.isPending}
              onClick={() => hallMutation.mutate()}
              className="rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand/90 disabled:opacity-60"
            >
              {editingHall ? 'Lưu thay đổi' : 'Tạo phòng'}
            </button>
          </>
        }
      >
        {hallError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{hallError}</span>
          </div>
        )}
        <div className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-cinema-muted mb-1">Tên phòng *</label>
            <input
              type="text"
              value={hallName}
              onChange={(e) => setHallName(e.target.value)}
              placeholder="Hall 4 - IMAX"
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-cinema-muted mb-1">Loại phòng</label>
            <input
              type="text"
              value={hallType}
              onChange={(e) => setHallType(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-cinema-muted mb-1">Số hàng</label>
              <input
                type="number"
                min={1}
                max={26}
                value={hallRows}
                onChange={(e) => setHallRows(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-cinema-muted mb-1">Số cột</label>
              <input
                type="number"
                min={1}
                max={40}
                value={hallCols}
                onChange={(e) => setHallCols(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
          </div>
        </div>
      </AdminModal>
    </AdminLayout>
  );
};

export default AdminCinemasPage;
