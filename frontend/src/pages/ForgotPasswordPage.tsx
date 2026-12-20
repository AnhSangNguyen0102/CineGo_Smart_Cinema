import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Mail,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
  KeyRound,
  Copy,
  Check,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import AmbientEffects from '../components/effects/AmbientEffects';
import { requestPasswordReset } from '../api/auth';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [demoToken, setDemoToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setFieldError('Email address is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFieldError('Please enter a valid email address.');
      return;
    }
    setFieldError(null);
    setIsLoading(true);

    try {
      const res = await requestPasswordReset(cleanEmail);
      setSubmittedMessage(
        res.message ||
          'If an account exists for that email address, password reset instructions have been issued.'
      );
      setDemoToken(res.demo_token || null);
    } catch (err: any) {
      setServerError(
        err?.response?.data?.detail ||
          err?.message ||
          'Unable to process your request right now. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyToken = async () => {
    if (!demoToken) return;
    try {
      await navigator.clipboard.writeText(demoToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // Clipboard fallback ignored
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
              <KeyRound className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Forgot Password
            </h1>
            <p className="mt-2 text-sm text-cinema-muted">
              Enter your registered email address and we&apos;ll send you a one-time link to reset your password.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200"
            >
              <AlertCircle className="h-5 w-5 shrink-0 text-red-400 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {submittedMessage ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-start gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-100"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">Check your inbox</p>
                  <p className="mt-1 text-emerald-100/90">{submittedMessage}</p>
                </div>
              </div>

              {demoToken && (
                <div className="rounded-xl border border-accent-gold/40 bg-accent-gold/10 p-4 text-xs text-amber-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold uppercase tracking-wider text-accent-gold">
                      Dev / Demo Reset Token
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyToken}
                      className="inline-flex items-center gap-1 rounded-md border border-accent-gold/30 bg-black/25 px-2 py-1 text-[11px] font-semibold text-amber-100 hover:bg-black/40 transition-colors"
                    >
                      {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedToken ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="font-mono break-all rounded-lg bg-black/30 px-2.5 py-2 text-[11px] text-white">
                    {demoToken}
                  </p>
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(demoToken)}`}
                    className="inline-flex w-full items-center justify-center rounded-btn bg-accent-gold px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-105 transition"
                  >
                    Continue to Reset Password
                  </Link>
                </div>
              )}

              <div className="pt-2 text-center text-sm text-cinema-muted">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 font-semibold text-white hover:text-brand transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to Sign In
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div>
                <label htmlFor="forgot-email" className="block text-sm font-semibold text-cinema-text mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cinema-subtle" />
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldError) setFieldError(null);
                    }}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className={`w-full rounded-xl border bg-cinema-dark/80 pl-10 pr-4 py-3 text-sm text-white placeholder:text-cinema-subtle focus:outline-none focus:ring-2 transition ${
                      fieldError
                        ? 'border-red-500/70 focus:ring-red-500/30'
                        : 'border-cinema-border focus:border-brand focus:ring-brand/30'
                    }`}
                  />
                </div>
                {fieldError && <p className="mt-1.5 text-xs text-red-400">{fieldError}</p>}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-btn bg-brand px-4 py-3 text-sm font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand/90 disabled:opacity-60 transition"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending Reset Link...
                  </>
                ) : (
                  'Send Reset Link'
                )}
              </button>

              <div className="pt-1 text-center text-sm text-cinema-muted">
                Remembered your password?{' '}
                <Link to="/login" className="font-semibold text-white hover:text-brand transition-colors">
                  Back to Sign In
                </Link>
              </div>
            </form>
          )}
        </div>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
