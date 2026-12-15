import { useState } from 'react';
import { Activity, AlertCircle, ArrowRight, KeyRound, Lock, Mail, Sparkles } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const { login, demoLogin, isAuthenticated, initializing } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  if (!initializing && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const validate = () => {
    const errors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setApiError(err?.message || 'Sign in failed. Verify your credentials and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setApiError(null);
    setFieldErrors({});
    setDemoLoading(true);
    try {
      await demoLogin();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setApiError(err?.message || 'Unable to sign in with the Demo Engineer account.');
    } finally {
      setDemoLoading(false);
    }
  };

  const busy = submitting || demoLoading;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10 text-slate-100">
      {/* Subtle SRE command grid backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 0%, rgba(34, 211, 238, 0.16), transparent 55%), linear-gradient(to right, rgba(30, 41, 59, 0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(30, 41, 59, 0.45) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 40px 40px, 40px 40px',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md">
        {/* Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 shadow-lg shadow-cyan-500/10">
            <Activity className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white">OpsPulse</h1>
            <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-300">
              SRE CONSOLE
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-400">
            Incident response, SLA countdown tracking &amp; operational runbooks
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/90 p-6 shadow-2xl backdrop-blur-md sm:p-7">
          {apiError ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{apiError}</span>
            </div>
          ) : null}

          {/* One-click Demo Engineer Login */}
          <div className="mb-5 rounded-xl border border-cyan-500/30 bg-cyan-500/8 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
                  <Sparkles className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>Instant Sandbox Access</span>
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                  demo@opspulse.dev · Pre-seeded incidents &amp; runbooks
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={busy}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition-all hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{demoLoading ? 'Signing in as Demo Engineer...' : 'Demo Engineer Login'}</span>
            </button>
          </div>

          <div className="relative my-5 flex items-center">
            <div className="flex-grow border-t border-slate-800" />
            <span className="mx-3 shrink-0 font-mono text-[11px] uppercase tracking-wider text-slate-500">
              or operator credentials
            </span>
            <div className="flex-grow border-t border-slate-800" />
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-slate-300">
                Work Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: null }));
                  }}
                  placeholder="oncall@opspulse.dev"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                  className={`w-full rounded-lg border bg-slate-950/90 py-2.5 pr-3 pl-9 text-sm text-slate-100 placeholder-slate-500 transition-colors focus:outline-none ${
                    fieldErrors.email
                      ? 'border-rose-500/60 focus:border-rose-400'
                      : 'border-slate-800 focus:border-cyan-500/60'
                  }`}
                />
              </div>
              {fieldErrors.email ? (
                <p id="email-error" className="mt-1.5 text-xs text-rose-400">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-medium text-slate-300">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: null }));
                  }}
                  placeholder="Enter your password"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                  className={`w-full rounded-lg border bg-slate-950/90 py-2.5 pr-3 pl-9 text-sm text-slate-100 placeholder-slate-500 transition-colors focus:outline-none ${
                    fieldErrors.password
                      ? 'border-rose-500/60 focus:border-rose-400'
                      : 'border-slate-800 focus:border-cyan-500/60'
                  }`}
                />
              </div>
              {fieldErrors.password ? (
                <p id="password-error" className="mt-1.5 text-xs text-rose-400">
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{submitting ? 'Authenticating...' : 'Sign in to Console'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-400">
            New responder on rotation?{' '}
            <Link to="/register" className="font-medium text-cyan-400 hover:text-cyan-300">
              Create an engineer account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
