import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { useKumbhPark } from '../services/kumbhparkStore';
import { UserRole } from '../types';

interface AuthPageProps {
  initialMode?: 'login' | 'register' | 'reset';
  returnTo?: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  returnTo,
  onNavigate,
}) => {
  const {
    login,
    register,
    requestPasswordReset,
    quickSwitchDemoUser,
    sessionExpiredNotice,
    clearSessionExpiredNotice,
  } = useKumbhPark();

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);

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
    const res = await requestPasswordReset(resetEmail);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleDemoLogin = async (role: UserRole) => {
    const user = await quickSwitchDemoUser(role);
    if (user) routeAfterAuth(user.role);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 flex flex-col gap-6">
      {sessionExpiredNotice && (
        <div
          role="alert"
          className="rounded-xl bg-[#FFE8CC] text-[#5C3000] border border-[#8F4E00]/30 p-4 text-xs font-medium flex items-start gap-2.5"
        >
          <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{sessionExpiredNotice}</span>
        </div>
      )}

      <div className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-6 flex flex-col gap-5">
        {/* Segmented Mode Selector */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F5F3F0]" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setFeedback(null);
            }}
            className={`min-h-[40px] rounded-md text-sm font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-[#FFFFFF] text-[#1B1C1A] border border-[#DEC0B6]/60'
                : 'text-[#57423A] hover:text-[#1B1C1A]'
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
            className={`min-h-[40px] rounded-md text-sm font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-[#FFFFFF] text-[#1B1C1A] border border-[#DEC0B6]/60'
                : 'text-[#57423A] hover:text-[#1B1C1A]'
            }`}
          >
            Create account
          </button>
        </div>

        {feedback && (
          <div
            role="alert"
            className={`rounded-lg p-3.5 text-xs font-medium flex items-start gap-2 ${
              feedback.ok
                ? 'bg-[#A7F2D2]/60 text-[#003828]'
                : 'bg-[#FFDAD6] text-[#410002]'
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
              <h1 className="font-display text-xl font-semibold text-[#1B1C1A]">Welcome back</h1>
              <p className="text-sm text-[#57423A]">
                Sign in to manage your parking requests or listings.
              </p>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">Email address</span>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="ramesh.k@example.in"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1B1C1A]">Password</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setFeedback(null);
                  }}
                  className="text-xs font-semibold text-[#943400] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] disabled:opacity-50 text-sm font-semibold"
            >
              {submitting ? 'Signing in...' : 'Sign in to KumbhPark'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="flex flex-col gap-4">
            <div>
              <h1 className="font-display text-xl font-semibold text-[#1B1C1A]">
                Create free account
              </h1>
              <p className="text-sm text-[#57423A]">Select Visitor or Parking Owner.</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRegRole('visitor')}
                className={`min-h-[56px] p-2.5 rounded-lg border text-center transition-colors ${
                  regRole === 'visitor'
                    ? 'border-[#943400] bg-[#FBDCD1]/40 text-[#1B1C1A]'
                    : 'border-[#DEC0B6] bg-[#FFFFFF] text-[#57423A]'
                }`}
              >
                <span className="block text-sm font-semibold">Visitor</span>
                <span className="block text-xs text-[#57423A]">Find parking</span>
              </button>
              <button
                type="button"
                onClick={() => setRegRole('owner')}
                className={`min-h-[56px] p-2.5 rounded-lg border text-center transition-colors ${
                  regRole === 'owner'
                    ? 'border-[#943400] bg-[#FBDCD1]/40 text-[#1B1C1A]'
                    : 'border-[#DEC0B6] bg-[#FFFFFF] text-[#57423A]'
                }`}
              >
                <span className="block text-sm font-semibold">Parking Owner</span>
                <span className="block text-xs text-[#57423A]">List a space</span>
              </button>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">Full name</span>
              <input
                type="text"
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Sunita Deshmukh"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">10-digit Indian mobile</span>
              <input
                type="tel"
                inputMode="numeric"
                required
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                placeholder="9823012345"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm font-mono text-[#1B1C1A]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">Email address</span>
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="sunita.d@example.in"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">Password (8+ characters)</span>
              <input
                type="password"
                required
                minLength={8}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A]"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] disabled:opacity-50 text-sm font-semibold"
            >
              {submitting ? 'Creating account...' : 'Create free account'}
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset} className="flex flex-col gap-4">
            <div>
              <h1 className="font-display text-xl font-semibold text-[#1B1C1A]">Reset password</h1>
              <p className="text-sm text-[#57423A]">
                Enter your registered email to receive a time-limited reset link.
              </p>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">Email address</span>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="ramesh.k@example.in"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A]"
              />
            </label>
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] text-sm font-semibold"
            >
              Send reset link
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setFeedback(null);
              }}
              className="text-xs font-semibold text-[#57423A] hover:underline self-center"
            >
              Back to Sign in
            </button>
          </form>
        )}
      </div>

      {/* Quick Role Switcher for Testing All Three Personas */}
      <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-4 flex flex-col gap-2.5">
        <span className="text-xs font-semibold text-[#57423A]">
          Quick sample account sign-in (for evaluating role flows)
        </span>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleDemoLogin('visitor')}
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] hover:border-[#943400] text-xs font-semibold text-[#1B1C1A]"
          >
            Visitor
          </button>
          <button
            type="button"
            onClick={() => handleDemoLogin('owner')}
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] hover:border-[#943400] text-xs font-semibold text-[#1B1C1A]"
          >
            Owner
          </button>
          <button
            type="button"
            onClick={() => handleDemoLogin('admin')}
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] hover:border-[#943400] text-xs font-semibold text-[#1B1C1A]"
          >
            Admin
          </button>
        </div>
        <p className="text-[11px] text-[#57423A] leading-normal">
          Admin accounts cannot be self-registered and are provisioned by an operator (FR-AUTH-09).
        </p>
      </div>
    </div>
  );
};
