import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { useKumbhPark } from '../services/kumbhparkStore';
import { UserRole } from '../types';

interface AuthPageProps {
  initialMode?: 'login' | 'register' | 'reset';
  resetToken?: string;
  returnTo?: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  resetToken: initialResetToken = '',
  returnTo,
  onNavigate,
}) => {
  const {
    login,
    register,
    requestPasswordReset,
    confirmPasswordReset,
    quickSwitchDemoUser,
    sessionExpiredNotice,
    clearSessionExpiredNotice,
  } = useKumbhPark();

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);

  React.useEffect(() => {
    setMode(initialMode);
    setFeedback(null);
  }, [initialMode]);

  React.useEffect(() => {
    if (initialResetToken) {
      setHasResetToken(true);
      setResetTokenInput(initialResetToken);
    }
  }, [initialResetToken]);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [regRole, setRegRole] = useState<'visitor' | 'owner'>('visitor');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // Reset state
  const [resetEmail, setResetEmail] = useState('');
  const [hasResetToken, setHasResetToken] = useState(Boolean(initialResetToken));
  const [resetTokenInput, setResetTokenInput] = useState(initialResetToken);
  const [newResetPassword, setNewResetPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const routeAfterAuth = (role: UserRole) => {
    if (returnTo) {
      onNavigate(returnTo);
      return;
    }
    if (role === 'admin') onNavigate({ name: 'admin' });
    else if (role === 'owner') onNavigate({ name: 'owner' });
    else onNavigate({ name: 'visitor' });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFeedback(null);
    clearSessionExpiredNotice();

    const res = await login(loginEmail, loginPassword);
    if (res.ok && res.data) {
      routeAfterAuth(res.data.role);
    } else {
      setFeedback({ ok: false, text: res.message });
    }
    setSubmitting(false);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFeedback(null);

    const res = await register({
      name: regName,
      email: regEmail,
      phone: regPhone,
      password: regPassword,
      role: regRole,
    });

    if (res.ok && res.data) {
      routeAfterAuth(res.data.role);
    } else {
      setFeedback({ ok: false, text: res.message });
    }
    setSubmitting(false);
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    if (hasResetToken) {
      const res = await confirmPasswordReset(resetTokenInput, newResetPassword);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setHasResetToken(false);
        setResetTokenInput('');
        setNewResetPassword('');
        setMode('login');
      }
    } else {
      const res = await requestPasswordReset(resetEmail);
      setFeedback({ ok: res.ok, text: res.message });
    }
    setSubmitting(false);
  };

  const handleDemoLogin = async (role: UserRole) => {
    if (submitting) return;
    setSubmitting(true);
    setFeedback(null);
    const user = await quickSwitchDemoUser(role);
    setSubmitting(false);
    if (user) {
      routeAfterAuth(user.role);
    } else {
      setFeedback({
        ok: false,
        text: `Sample ${role} sign-in is unavailable. Please ensure the backend server is running.`,
      });
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 flex flex-col gap-6">
      {sessionExpiredNotice && (
        <div
          role="alert"
          className="rounded-xl bg-[#FFF7ED] text-[#9A3412] border border-[#EA580C]/25 p-4 text-xs font-medium flex items-start gap-2.5"
        >
          <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{sessionExpiredNotice}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-6 flex flex-col gap-5">
        {/* Segmented Mode Selector */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setFeedback(null);
            }}
            className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setMode('register');
              setFeedback(null);
            }}
            className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Create account
          </button>
        </div>

        {feedback && (
          <div
            role="alert"
            className={`rounded-xl p-3.5 text-xs font-medium flex items-start gap-2 border ${
              feedback.ok
                ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/20'
                : 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/20'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#0F172A]">Welcome back</h1>
              <p className="text-sm text-[#475569]">
                Sign in to manage your parking reservations or listings.
              </p>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Email address</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="ramesh.k@example.in"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">Password</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setFeedback(null);
                  }}
                  className="text-xs font-semibold text-[#059669] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-[#059669] text-white hover:bg-[#047857] disabled:opacity-50 text-sm font-semibold transition-colors"
            >
              {submitting ? 'Signing in...' : 'Sign in to KumbhPark'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="flex flex-col gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#0F172A]">
                Create free account
              </h1>
              <p className="text-sm text-[#475569]">Select Visitor or Parking Owner.</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRegRole('visitor')}
                className={`min-h-[56px] p-2.5 rounded-xl border text-center transition-colors ${
                  regRole === 'visitor'
                    ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                    : 'border-[#CBD5E1] bg-white text-[#475569]'
                }`}
              >
                <span className="block text-sm font-semibold">Visitor</span>
                <span className="block text-xs opacity-80">Find parking</span>
              </button>
              <button
                type="button"
                onClick={() => setRegRole('owner')}
                className={`min-h-[56px] p-2.5 rounded-xl border text-center transition-colors ${
                  regRole === 'owner'
                    ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                    : 'border-[#CBD5E1] bg-white text-[#475569]'
                }`}
              >
                <span className="block text-sm font-semibold">Parking Owner</span>
                <span className="block text-xs opacity-80">List a space</span>
              </button>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Full name</span>
              <input
                type="text"
                required
                autoComplete="name"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Sunita Deshmukh"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">10-digit Indian mobile</span>
              <input
                type="tel"
                inputMode="numeric"
                required
                autoComplete="tel"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                placeholder="9823012345"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Email address</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="sunita.d@example.in"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Password (8+ characters)</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-[#059669] text-white hover:bg-[#047857] disabled:opacity-50 text-sm font-semibold transition-colors"
            >
              {submitting ? 'Creating account...' : 'Create free account'}
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset} className="flex flex-col gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#0F172A]">
                {hasResetToken ? 'Set new password' : 'Reset password'}
              </h1>
              <p className="text-sm text-[#475569]">
                {hasResetToken
                  ? 'Enter your reset token and choose a new password (8+ characters).'
                  : 'Enter your registered email to receive a time-limited reset link.'}
              </p>
            </div>
            {!hasResetToken ? (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Email address</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="ramesh.k@example.in"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                />
              </label>
            ) : (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0F172A]">Reset token</span>
                  <input
                    type="text"
                    required
                    value={resetTokenInput}
                    onChange={(e) => setResetTokenInput(e.target.value)}
                    placeholder="Paste reset token"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    New password (8+ characters)
                  </span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newResetPassword}
                    onChange={(e) => setNewResetPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                  />
                </label>
              </>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-[#059669] text-white hover:bg-[#047857] disabled:opacity-50 text-sm font-semibold transition-colors"
            >
              {submitting
                ? 'Processing...'
                : hasResetToken
                ? 'Confirm password reset'
                : 'Send reset link'}
            </button>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setHasResetToken((v) => !v);
                  setFeedback(null);
                }}
                className="font-semibold text-[#059669] hover:underline"
              >
                {hasResetToken ? 'Need a reset link?' : 'Already have a token?'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setFeedback(null);
                }}
                className="font-semibold text-[#475569] hover:underline"
              >
                Back to Sign in
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Quick Role Switcher for Testing All Three Personas */}
      <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-2.5">
        <span className="text-xs font-semibold text-[#475569]">
          Quick sample account sign-in (dev/test only)
        </span>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleDemoLogin('visitor')}
            className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#059669] text-xs font-semibold text-[#0F172A]"
          >
            Visitor
          </button>
          <button
            type="button"
            onClick={() => handleDemoLogin('owner')}
            className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#059669] text-xs font-semibold text-[#0F172A]"
          >
            Owner
          </button>
          <button
            type="button"
            onClick={() => handleDemoLogin('admin')}
            className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#059669] text-xs font-semibold text-[#0F172A]"
          >
            Admin
          </button>
        </div>
        <p className="text-[11px] text-[#64748B] leading-normal">
          Admin accounts cannot be self-registered and are provisioned by an operator (FR-AUTH-09).
        </p>
      </div>
    </div>
  );
};
