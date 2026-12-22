import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  UtensilsCrossed,
  TicketPercent,
  Pencil,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminModal from '../../components/admin/AdminModal';
import {
  listAdminFood,
  createAdminFood,
  updateAdminFood,
  listAdminVouchers,
  createAdminVoucher,
  updateAdminVoucher,
  AdminFoodItem,
} from '../../api/admin';
import { PublicVoucher } from '../../api/catalog';
import { formatCurrencyVND, formatVietnamDateTime } from '../../utils/formatters';
import { extractApiErrorMessage } from '../../utils/errors';

function isoToVnLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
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
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute').padStart(2, '0')}`;
}

function vnLocalInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(`${value}:00+07:00`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export const AdminFoodPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'food' | 'vouchers'>('food');

  // Food modal
  const [foodModal, setFoodModal] = useState(false);
  const [editingFood, setEditingFood] = useState<AdminFoodItem | null>(null);
  const [foodName, setFoodName] = useState('');
  const [foodCategory, setFoodCategory] = useState('Combo');
  const [foodPrice, setFoodPrice] = useState('89000');
  const [foodStock, setFoodStock] = useState('100');
  const [foodImage, setFoodImage] = useState('');
  const [foodStatus, setFoodStatus] = useState<'active' | 'inactive'>('active');

  // Voucher modal
  const [voucherModal, setVoucherModal] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<PublicVoucher | null>(null);
  const [vCode, setVCode] = useState('');
  const [vType, setVType] = useState<'fixed' | 'percent'>('fixed');
  const [vValue, setVValue] = useState('30000');
  const [vMinOrder, setVMinOrder] = useState('150000');
  const [vMaxDiscount, setVMaxDiscount] = useState('0');
  const [vUsageLimit, setVUsageLimit] = useState('100');
  const [vEndsLocal, setVEndsLocal] = useState('');
  const [vStatus, setVStatus] = useState<'active' | 'inactive'>('active');

  const [formError, setFormError] = useState<string | null>(null);

  const { data: foods = [], isLoading: isFoodLoading } = useQuery<AdminFoodItem[]>({
    queryKey: ['admin-food'],
    queryFn: listAdminFood,
  });

  const { data: vouchers = [], isLoading: isVouchersLoading } = useQuery<PublicVoucher[]>({
    queryKey: ['admin-vouchers'],
    queryFn: listAdminVouchers,
  });

  const foodMutation = useMutation({
    mutationFn: async () => {
      if (!foodName.trim() || !foodCategory.trim()) {
        throw new Error('Tên món và danh mục không được để trống.');
      }
      const price = Number(foodPrice);
      const stock = Number(foodStock);
      if (!Number.isFinite(price) || price < 0) {
        throw new Error('Giá bán phải là số lớn hơn hoặc bằng 0.');
      }
      if (!Number.isFinite(stock) || !Number.isInteger(stock) || stock < 0) {
        throw new Error('Tồn kho phải là số nguyên không âm.');
      }
      const payload = {
        name: foodName.trim(),
        category: foodCategory.trim(),
        price,
        stock,
        image_url: foodImage.trim() || null,
        status: foodStatus,
      };
      if (editingFood) return updateAdminFood(editingFood.id, payload);
      return createAdminFood(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-food'] });
      setFoodModal(false);
      setFormError(null);
    },
    onError: (err: unknown) => setFormError(extractApiErrorMessage(err, 'Lỗi lưu món.')),
  });

  const voucherMutation = useMutation({
    mutationFn: async () => {
      const value = Number(vValue);
      const minOrder = Number(vMinOrder);
      const maxDiscount = Number(vMaxDiscount);
      const usageLimit = vUsageLimit.trim() ? Number(vUsageLimit) : null;
      if (!Number.isFinite(value) || value <= 0) {
        throw new Error('Giá trị giảm phải lớn hơn 0.');
      }
      if (vType === 'percent' && value > 100) {
        throw new Error('Giá trị giảm theo phần trăm không được vượt quá 100%.');
      }
      if (!Number.isFinite(minOrder) || minOrder < 0) {
        throw new Error('Đơn tối thiểu phải lớn hơn hoặc bằng 0.');
      }
      if (!Number.isFinite(maxDiscount) || maxDiscount < 0) {
        throw new Error('Giảm tối đa phải lớn hơn hoặc bằng 0.');
      }
      if (usageLimit !== null && (!Number.isInteger(usageLimit) || usageLimit < 0)) {
        throw new Error('Giới hạn lượt dùng phải là số nguyên không âm.');
      }
      const endsIso = vnLocalInputToIso(vEndsLocal);
      if (editingVoucher) {
        return updateAdminVoucher(editingVoucher.id, {
          value,
          min_order: minOrder,
          max_discount: maxDiscount,
          usage_limit: usageLimit,
          ends_at: endsIso,
          status: vStatus,
        });
      }
      const trimmedCode = vCode.trim().toUpperCase();
      if (!trimmedCode) throw new Error('Mã voucher không được để trống.');
      if (trimmedCode.length < 3) throw new Error('Mã voucher phải có ít nhất 3 ký tự.');
      return createAdminVoucher({
        code: trimmedCode,
        voucher_type: vType,
        value,
        min_order: minOrder,
        max_discount: maxDiscount,
        usage_limit: usageLimit,
        ends_at: endsIso,
        status: vStatus,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-vouchers'] });
      setVoucherModal(false);
      setFormError(null);
    },
    onError: (err: unknown) =>
      setFormError(extractApiErrorMessage(err, 'Lỗi lưu mã giảm giá.')),
  });

  const openNewFood = () => {
    setEditingFood(null);
    setFoodName('');
    setFoodCategory('Combo');
    setFoodPrice('89000');
    setFoodStock('100');
    setFoodImage('');
    setFoodStatus('active');
    setFormError(null);
    setFoodModal(true);
  };

  const openEditFood = (item: AdminFoodItem) => {
    setEditingFood(item);
    setFoodName(item.name);
    setFoodCategory(item.category);
    setFoodPrice(String(item.price));
    setFoodStock(String(item.stock));
    setFoodImage(item.image_url || '');
    setFoodStatus(item.status);
    setFormError(null);
    setFoodModal(true);
  };

  const openNewVoucher = () => {
    setEditingVoucher(null);
    setVCode('');
    setVType('fixed');
    setVValue('30000');
    setVMinOrder('150000');
    setVMaxDiscount('0');
    setVUsageLimit('100');
    setVEndsLocal('');
    setVStatus('active');
    setFormError(null);
    setVoucherModal(true);
  };

  const openEditVoucher = (v: PublicVoucher) => {
    setEditingVoucher(v);
    setVCode(v.code);
    setVType(v.voucher_type === 'percent' ? 'percent' : 'fixed');
    setVValue(String(v.value));
    setVMinOrder(String(v.min_order));
    setVMaxDiscount(String(v.max_discount));
    setVUsageLimit(v.usage_limit != null ? String(v.usage_limit) : '');
    setVEndsLocal(isoToVnLocalInput(v.ends_at));
    setVStatus(v.status === 'inactive' ? 'inactive' : 'active');
    setFormError(null);
    setVoucherModal(true);
  };

  return (
    <AdminLayout
      title="Bắp nước & Mã giảm giá"
      subtitle="Quản lý danh mục đồ ăn thức uống tại quầy và phát hành mã khuyến mãi."
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openNewFood}
            className="inline-flex items-center gap-1.5 rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            Thêm món
          </button>
          <button
            type="button"
            onClick={openNewVoucher}
            className="inline-flex items-center gap-1.5 rounded-btn border border-accent-gold/50 bg-accent-gold/15 px-4 py-2 text-xs font-bold text-accent-gold hover:bg-accent-gold/25"
          >
            <Plus className="h-4 w-4" />
            Thêm voucher
          </button>
        </div>
      }
    >
      {/* Tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('food')}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
            activeTab === 'food'
              ? 'border-brand bg-brand text-white'
              : 'border-cinema-border bg-cinema-surface/80 text-cinema-muted hover:text-white'
          }`}
        >
          <UtensilsCrossed className="h-4 w-4" />
          Bắp nước ({foods.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('vouchers')}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
            activeTab === 'vouchers'
              ? 'border-brand bg-brand text-white'
              : 'border-cinema-border bg-cinema-surface/80 text-cinema-muted hover:text-white'
          }`}
        >
          <TicketPercent className="h-4 w-4" />
          Voucher ({vouchers.length})
        </button>
      </div>

      {activeTab === 'food' ? (
        <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6">
          {isFoodLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-brand mr-2" />
              <span className="text-sm text-cinema-muted">Đang tải danh mục bắp nước...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-cinema-border text-xs uppercase text-cinema-subtle">
                  <tr>
                    <th className="py-3 pr-4">Tên món / Combo</th>
                    <th className="py-3 pr-4">Danh mục</th>
                    <th className="py-3 pr-4">Đơn giá</th>
                    <th className="py-3 pr-4">Tồn kho</th>
                    <th className="py-3 pr-4">Trạng thái</th>
                    <th className="py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cinema-border/60">
                  {foods.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3.5 pr-4 font-bold text-white">{item.name}</td>
                      <td className="py-3.5 pr-4 text-xs text-cinema-muted">{item.category}</td>
                      <td className="py-3.5 pr-4 font-semibold text-accent-gold">
                        {formatCurrencyVND(item.price)}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-white">{item.stock}</td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            item.status === 'active'
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-slate-500/40 bg-slate-500/15 text-slate-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditFood(item)}
                          className="inline-flex items-center gap-1 rounded-btn border border-cinema-border bg-cinema-cardElevated px-3 py-1.5 text-xs font-semibold text-white hover:border-brand"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-cinema-border bg-cinema-surface/85 p-6">
          {isVouchersLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-accent-gold mr-2" />
              <span className="text-sm text-cinema-muted">Đang tải danh sách voucher...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-cinema-border text-xs uppercase text-cinema-subtle">
                  <tr>
                    <th className="py-3 pr-4">Mã</th>
                    <th className="py-3 pr-4">Loại & Giá trị</th>
                    <th className="py-3 pr-4">Đơn tối thiểu</th>
                    <th className="py-3 pr-4">Đã dùng / Giới hạn</th>
                    <th className="py-3 pr-4">Hết hạn</th>
                    <th className="py-3 pr-4">Trạng thái</th>
                    <th className="py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cinema-border/60">
                  {vouchers.map((v) => (
                    <tr key={v.id}>
                      <td className="py-3.5 pr-4 font-mono font-extrabold text-accent-gold">{v.code}</td>
                      <td className="py-3.5 pr-4 text-xs text-white">
                        {v.voucher_type === 'percent'
                          ? `${v.value}% (tối đa ${formatCurrencyVND(v.max_discount)})`
                          : formatCurrencyVND(v.value)}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-cinema-muted">
                        {formatCurrencyVND(v.min_order)}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-white">
                        {v.usage_count} / {v.usage_limit ?? '∞'}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-cinema-muted">
                        {v.ends_at ? formatVietnamDateTime(v.ends_at) : 'Không giới hạn'}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            v.status === 'active'
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-slate-500/40 bg-slate-500/15 text-slate-300'
                          }`}
                        >
                          {v.status}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditVoucher(v)}
                          className="inline-flex items-center gap-1 rounded-btn border border-cinema-border bg-cinema-cardElevated px-3 py-1.5 text-xs font-semibold text-white hover:border-brand"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Food Modal */}
      <AdminModal
        isOpen={foodModal}
        onClose={() => setFoodModal(false)}
        title={editingFood ? 'Cập nhật món' : 'Thêm món bắp nước'}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFoodModal(false)}
              className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={foodMutation.isPending}
              onClick={() => foodMutation.mutate()}
              className="rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand/90 disabled:opacity-60"
            >
              Lưu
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
        <div className="space-y-3 text-sm">
          <div>
            <label className="block text-xs text-cinema-muted mb-1">Tên món *</label>
            <input
              type="text"
              value={foodName}
              onChange={(e) => setFoodName(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Danh mục *</label>
              <input
                type="text"
                value={foodCategory}
                onChange={(e) => setFoodCategory(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Trạng thái</label>
              <select
                value={foodStatus}
                onChange={(e) => setFoodStatus(e.target.value as 'active' | 'inactive')}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              >
                <option value="active">active</option>
                <option value="inactive">inactive</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Giá bán (VNĐ)</label>
              <input
                type="number"
                min={0}
                value={foodPrice}
                onChange={(e) => setFoodPrice(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Tồn kho</label>
              <input
                type="number"
                min={0}
                value={foodStock}
                onChange={(e) => setFoodStock(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-cinema-muted mb-1">Image URL</label>
            <input
              type="url"
              value={foodImage}
              onChange={(e) => setFoodImage(e.target.value)}
              className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
            />
          </div>
        </div>
      </AdminModal>

      {/* Voucher Modal */}
      <AdminModal
        isOpen={voucherModal}
        onClose={() => setVoucherModal(false)}
        title={editingVoucher ? `Cập nhật ${editingVoucher.code}` : 'Tạo Voucher mới'}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setVoucherModal(false)}
              className="rounded-btn border border-cinema-border px-4 py-2 text-xs font-bold text-cinema-muted hover:text-white"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={voucherMutation.isPending}
              onClick={() => voucherMutation.mutate()}
              className="rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand/90 disabled:opacity-60"
            >
              Lưu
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
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Mã Code *</label>
              <input
                type="text"
                disabled={Boolean(editingVoucher)}
                value={vCode}
                onChange={(e) => setVCode(e.target.value.toUpperCase())}
                placeholder="CINEGO50K"
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white font-mono disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Loại giảm</label>
              <select
                disabled={Boolean(editingVoucher)}
                value={vType}
                onChange={(e) => setVType(e.target.value as 'fixed' | 'percent')}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white disabled:opacity-50"
              >
                <option value="fixed">Số tiền cố định (VNĐ)</option>
                <option value="percent">Phần trăm (%)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Giá trị giảm *</label>
              <input
                type="number"
                min={1}
                value={vValue}
                onChange={(e) => setVValue(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Đơn tối thiểu (VNĐ)</label>
              <input
                type="number"
                min={0}
                value={vMinOrder}
                onChange={(e) => setVMinOrder(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Giảm tối đa (VNĐ)</label>
              <input
                type="number"
                min={0}
                value={vMaxDiscount}
                onChange={(e) => setVMaxDiscount(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Giới hạn lượt</label>
              <input
                type="number"
                min={0}
                value={vUsageLimit}
                onChange={(e) => setVUsageLimit(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Hạn sử dụng</label>
              <input
                type="datetime-local"
                value={vEndsLocal}
                onChange={(e) => setVEndsLocal(e.target.value)}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-2.5 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-cinema-muted mb-1">Trạng thái</label>
              <select
                value={vStatus}
                onChange={(e) => setVStatus(e.target.value as 'active' | 'inactive')}
                className="w-full rounded-xl border border-cinema-border bg-cinema-dark px-3.5 py-2 text-white"
              >
                <option value="active">active</option>
                <option value="inactive">inactive</option>
              </select>
            </div>
          </div>
        </div>
      </AdminModal>
    </AdminLayout>
  );
};

export default AdminFoodPage;
