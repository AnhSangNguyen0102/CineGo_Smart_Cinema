import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import { confirmPasswordReset } from '../api/auth';
import { extractApiErrorMessage } from '../utils/errors';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';

  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{
    token?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const validate = () => {
    const errs: { token?: string; newPassword?: string; confirmPassword?: string } = {};
    if (!token.trim()) {
      errs.token = 'Vui lòng nhập mã đặt lại mật khẩu.';
    } else if (token.trim().length < 32) {
      errs.token = 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.';
    }
    if (!newPassword) {
      errs.newPassword = 'Vui lòng nhập mật khẩu mới.';
    } else if (newPassword.length < 8) {
      errs.newPassword = 'Mật khẩu phải có ít nhất 8 ký tự.';
    } else if (newPassword.length > 128) {
      errs.newPassword = 'Mật khẩu tối đa 128 ký tự.';
    }
    if (!confirmPassword) {
      errs.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.';
    } else if (confirmPassword !== newPassword) {
      errs.confirmPassword = 'Mật khẩu nhập lại không khớp.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setIsLoading(true);
    try {
      await confirmPasswordReset({
        token: token.trim(),
        new_password: newPassword,
        new_password_confirmation: confirmPassword,
      });
      navigate('/login?reset=1', { replace: true });
    } catch (err: any) {
      const detail = extractApiErrorMessage(err, '');
      if (!detail || detail.toLowerCase().includes('invalid or expired reset token')) {
        setServerError('Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
      } else {
        setServerError(detail);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-transparent text-cinema-text flex flex-col overflow-x-clip">
      <AmbientEffects
        galaxy={{ nebulaOpacity: 0.9, starOpacity: 0.85 }}
        shootingStars={{ count: 4, angle: 32 }}
        cursorGlow={{ redOpacity: 0.08, indigoOpacity: 0.07, size: 480, easing: 0.08 }}
      />

      <Navbar />

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12 sm:py-16">
        <div className="w-full max-w-md rounded-2xl border border-cinema-border bg-cinema-surface/85 backdrop-blur-xl p-6 sm:p-8 shadow-2xl">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-brand/15 border border-brand/30 text-brand">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Đặt mật khẩu mới
            </h1>
            <p className="mt-2 text-sm text-cinema-muted">
              Chọn mật khẩu mới đủ mạnh. Tất cả phiên đăng nhập trước đó sẽ tự động đăng xuất sau khi cập nhật.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200"
            >
              <AlertCircle className="h-5 w-5 shrink-0 text-red-400 mt-0.5" />
              <div className="space-y-1">
                <p>{serverError}</p>
                <Link
                  to="/forgot-password"
                  className="inline-block text-xs font-semibold text-white underline underline-offset-2 hover:text-brand"
                >
                  Yêu cầu liên kết đặt lại mới
                </Link>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="reset-token" className="block text-sm font-semibold text-cinema-text mb-1.5">
                Mã đặt lại mật khẩu
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
                <input
                  id="reset-token"
                  type="text"
                  value={token}
                  onChange={(e) => {
                    setToken(e.target.value);
                    if (fieldErrors.token) setFieldErrors((p) => ({ ...p, token: undefined }));
                  }}
                  placeholder="Dán mã đặt lại mật khẩu một lần"
                  className={`w-full rounded-xl border bg-cinema-dark/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-cinema-subtle focus:outline-none focus:ring-2 transition ${
                    fieldErrors.token
                      ? 'border-red-500/70 focus:ring-red-500/30'
                      : 'border-cinema-border focus:border-brand focus:ring-brand/30'
                  }`}
                />
              </div>
              {fieldErrors.token && <p className="mt-1 text-xs text-red-400">{fieldErrors.token}</p>}
            </div>

            <div>
              <label htmlFor="reset-new-password" className="block text-sm font-semibold text-cinema-text mb-1.5">
                Mật khẩu mới
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
                <input
                  id="reset-new-password"
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (fieldErrors.newPassword) setFieldErrors((p) => ({ ...p, newPassword: undefined }));
                  }}
                  placeholder="Ít nhất 8 ký tự"
                  autoComplete="new-password"
                  className={`w-full rounded-xl border bg-cinema-dark/80 pl-10 pr-11 py-2.5 text-sm text-white placeholder:text-cinema-subtle focus:outline-none focus:ring-2 transition ${
                    fieldErrors.newPassword
                      ? 'border-red-500/70 focus:ring-red-500/30'
                      : 'border-cinema-border focus:border-brand focus:ring-brand/30'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-cinema-subtle hover:text-white"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.newPassword && (
                <p className="mt-1 text-xs text-red-400">{fieldErrors.newPassword}</p>
              )}
            </div>

            <div>
              <label htmlFor="reset-confirm-password" className="block text-sm font-semibold text-cinema-text mb-1.5">
                Xác nhận mật khẩu mới
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
                <input
                  id="reset-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (fieldErrors.confirmPassword)
                      setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                  }}
                  placeholder="Nhập lại mật khẩu mới"
                  autoComplete="new-password"
                  className={`w-full rounded-xl border bg-cinema-dark/80 pl-10 pr-11 py-2.5 text-sm text-white placeholder:text-cinema-subtle focus:outline-none focus:ring-2 transition ${
                    fieldErrors.confirmPassword
                      ? 'border-red-500/70 focus:ring-red-500/30'
                      : 'border-cinema-border focus:border-brand focus:ring-brand/30'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-cinema-subtle hover:text-white"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p className="mt-1 text-xs text-red-400">{fieldErrors.confirmPassword}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-btn bg-brand px-4 py-3 text-sm font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand/90 disabled:opacity-60 transition"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang cập nhật mật khẩu...
                </>
              ) : (
                'Đặt lại mật khẩu'
              )}
            </button>
          </form>

          <div className="mt-5 text-center text-sm text-cinema-muted">
            <Link to="/login" className="font-semibold text-white hover:text-brand transition-colors">
              Quay lại đăng nhập
            </Link>
          </div>
        </div>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};

export default ResetPasswordPage;
