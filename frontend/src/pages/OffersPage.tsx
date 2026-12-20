import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, TicketPercent, Copy, Check, Clock, Loader2, ArrowRight } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import { getPublicVouchers, PublicVoucher } from '../api/catalog';
import { formatCurrencyVND, formatVietnamDateTime } from '../utils/formatters';

export const OffersPage: React.FC = () => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const { data: vouchers = [], isLoading, isError, refetch } = useQuery<PublicVoucher[]>({
    queryKey: ['public-vouchers'],
    queryFn: getPublicVouchers,
  });

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    }
  };

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.9, starOpacity: 0.85 }}
        shootingStars={{ count: 5, angle: 32 }}
        cursorGlow={{ redOpacity: 0.08, indigoOpacity: 0.07, size: 520, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <section className="rounded-2xl border border-cinema-border bg-gradient-to-br from-cinema-surface/90 via-cinema-card/85 to-accent-gold/10 backdrop-blur-xl p-6 sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-gold/40 bg-accent-gold/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent-gold">
            <Sparkles className="h-3.5 w-3.5" />
            Ưu đãi thành viên CineGo
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Mã giảm giá & Khuyến mãi hiện hành
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-cinema-muted">
            Sao chép mã ưu đãi bên dưới và áp dụng ngay tại bước Thanh toán (Checkout) để nhận giá vé tốt nhất.
          </p>
        </section>

        {isLoading ? (
          <div className="flex items-center justify-center py-20 rounded-2xl border border-cinema-border bg-cinema-surface/70">
            <Loader2 className="h-6 w-6 animate-spin text-accent-gold mr-2.5" />
            <span className="text-sm text-cinema-muted">Đang tải danh sách ưu đãi...</span>
          </div>
        ) : isError ? (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center space-y-3">
            <p className="text-sm text-red-200">Không thể tải mã khuyến mãi lúc này.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-btn bg-brand px-4 py-2 text-xs font-bold text-white"
            >
              Thử lại
            </button>
          </div>
        ) : vouchers.length === 0 ? (
          <div className="rounded-2xl border border-cinema-border bg-cinema-surface/80 p-10 text-center space-y-3">
            <TicketPercent className="mx-auto h-10 w-10 text-cinema-subtle" />
            <h2 className="text-lg font-bold text-white">Hiện chưa có mã ưu đãi mới</h2>
            <p className="text-sm text-cinema-muted">
              Vui lòng quay lại sau hoặc theo dõi trang chủ để cập nhật chương trình khuyến mãi mới nhất.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {vouchers.map((v) => {
              const isCopied = copiedCode === v.code;
              const discountLabel =
                v.voucher_type === 'percent'
                  ? `Giảm ${v.value}%`
                  : `Giảm ${formatCurrencyVND(v.value)}`;
              const remainingUses =
                v.usage_limit != null ? Math.max(0, v.usage_limit - v.usage_count) : null;

              return (
                <div
                  key={v.code}
                  className="relative flex flex-col justify-between rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-6 shadow-xl hover:border-accent-gold/50 transition"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <span className="rounded-lg bg-brand/15 border border-brand/35 px-3 py-1 text-xs font-extrabold text-brand">
                        {discountLabel}
                      </span>
                      <span className="rounded-full bg-cinema-cardElevated px-2.5 py-0.5 text-[11px] font-semibold text-cinema-muted">
                        {remainingUses != null ? `Còn ${remainingUses} lượt` : 'Không giới hạn'}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-cinema-subtle">
                        Mã áp dụng
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-dashed border-accent-gold/50 bg-cinema-dark/80 px-3.5 py-2.5">
                        <span className="font-mono text-lg font-extrabold tracking-wider text-accent-gold">
                          {v.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(v.code)}
                          className="inline-flex items-center gap-1 rounded-btn bg-accent-gold px-3 py-1.5 text-xs font-bold text-slate-950 hover:brightness-105 transition"
                        >
                          {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {isCopied ? 'Đã chép' : 'Sao chép'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-cinema-muted pt-1">
                      <p>
                        Đơn tối thiểu:{' '}
                        <strong className="text-white">
                          {v.min_order > 0 ? formatCurrencyVND(v.min_order) : 'Không giới hạn'}
                        </strong>
                      </p>
                      {v.voucher_type === 'percent' && v.max_discount > 0 && (
                        <p>
                          Giảm tối đa:{' '}
                          <strong className="text-white">{formatCurrencyVND(v.max_discount)}</strong>
                        </p>
                      )}
                      <p className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-cinema-subtle" />
                        HSD:{' '}
                        <span className="text-white">
                          {v.ends_at ? formatVietnamDateTime(v.ends_at) : 'Không giới hạn'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-cinema-border/70">
                    <Link
                      to="/"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-white hover:text-brand transition-colors"
                    >
                      Chọn phim để áp dụng ngay
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};

export default OffersPage;
