import { useState } from 'react';
import { Activity, AlertCircle, ArrowRight, KeyRound, Lock, Mail } from 'lucide-react';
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
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-10 text-zinc-900">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-xs">
            <Activity className="h-5.5 w-5.5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">OpsPulse</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Incident response, SLA tracking &amp; operational runbooks
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-7">
          {apiError ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{apiError}</span>
            </div>
          ) : null}

          {/* One-click Demo Engineer Login */}
          <div className="mb-5 rounded-lg border border-zinc-200 bg-zinc-50/80 p-4">
            <p className="text-xs font-semibold text-zinc-900">Quick Evaluation Access</p>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
              demo@opspulse.dev · Pre-seeded incidents &amp; runbooks
            </p>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={busy}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-indigo-200 bg-white px-4 py-2 text-sm font-medium text-indigo-700 shadow-xs transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <span>{demoLoading ? 'Signing in as Demo Engineer...' : 'Demo Engineer Login'}</span>
            </button>
          </div>

          <div className="relative my-5 flex items-center">
            <div className="flex-grow border-t border-zinc-200" />
            <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              or operator credentials
            </span>
            <div className="flex-grow border-t border-zinc-200" />
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-zinc-700">
                Work Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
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
                  className={`w-full rounded-md border bg-white py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:outline-none ${
                    fieldErrors.email
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                      : 'border-zinc-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
                  }`}
                />
              </div>
              {fieldErrors.email ? (
                <p id="email-error" className="mt-1.5 text-xs text-rose-600">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-medium text-zinc-700">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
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
                  className={`w-full rounded-md border bg-white py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:outline-none ${
                    fieldErrors.password
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                      : 'border-zinc-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
                  }`}
                />
              </div>
              {fieldErrors.password ? (
                <p id="password-error" className="mt-1.5 text-xs text-rose-600">
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{submitting ? 'Authenticating...' : 'Sign in to Console'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-zinc-600">
            New responder on rotation?{' '}
            <Link to="/register" className="font-medium text-indigo-600 hover:text-indigo-700">
              Create an engineer account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
