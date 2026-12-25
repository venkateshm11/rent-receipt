import { useState, type FormEvent } from 'react';
import { Lock, LogIn, ShieldCheck, AlertCircle, Building2, Eye, EyeOff } from 'lucide-react';
import { formatFirebaseErrorMessage } from '../services/firestoreService';

export function LoginView({
  onSignIn,
  externalError,
  isOnline,
}: {
  onSignIn: (email: string, password: string) => Promise<void>;
  externalError: string | null;
  isOnline: boolean;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please enter both your owner email address and password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSignIn(email, password);
    } catch (err) {
      setError(formatFirebaseErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = error ?? externalError;

  return (
    <div className="min-h-dvh bg-[#F7F8F6] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-7">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1B4332] text-white shadow-sm ring-1 ring-[#132E22]/10">
            <Building2 className="h-7 w-7" />
          </div>
          <h1
            className="text-3xl font-bold tracking-tight text-[#132E22]"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            Chennakeshava Nilaya
          </h1>
          <p className="mt-1 text-sm font-medium text-[#4D5952]">Rent Receipt Manager · 26 Flats</p>
        </div>

        <div className="rounded-2xl border border-[#E3E7E3] bg-white p-6 shadow-sm sm:p-7">
          <div className="mb-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
            <ShieldCheck className="h-4 w-4" />
            Authorised Owner Sign In
          </div>

          {!isOnline ? (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#F3D8B1] bg-[#FEF6E8] p-3 text-xs text-[#94560A]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>You appear to be offline. An internet connection is required to sign in securely.</span>
            </div>
          ) : null}

          {displayError ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#F2C3C3] bg-[#FEF2F2] p-3 text-xs font-medium text-[#9B2C2C]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="owner-email" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Owner Email Address
              </label>
              <input
                id="owner-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@example.com"
                className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 text-sm text-[#17211C] placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
              />
            </div>

            <div>
              <label htmlFor="owner-password" className="block text-xs font-semibold text-[#17211C] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="owner-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-[#CBD2CC] bg-white px-3.5 py-2.5 pr-11 text-sm text-[#17211C] placeholder:text-[#8E9A93] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6C7871] hover:bg-[#F0F2EF] hover:text-[#17211C]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !isOnline}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#235741] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Sign In to Dashboard
                </>
              )}
            </button>
          </form>

          <div className="mt-5 flex items-center gap-2 rounded-xl bg-[#F2F7F4] px-3 py-2.5 text-[11px] text-[#4D5952]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
            <span>Protected by Firebase Authentication and strict owner-only Firestore security rules.</span>
          </div>
        </div>

        <p className="mt-5 text-center text-[11px] text-[#6C7871]">
          Rent collection window: 1st–5th of every month · IST (Asia/Kolkata)
        </p>
      </div>
    </div>
  );
}
