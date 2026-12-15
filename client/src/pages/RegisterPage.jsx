import { useState } from 'react';
import { Activity, AlertCircle, ArrowRight, Lock, Mail, Shield, User } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterPage() {
  const { register, isAuthenticated, initializing } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('engineer');
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (!initializing && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const validate = () => {
    const errors = {};
    if (!name.trim() || name.trim().length < 2) {
      errors.name = 'Full name must be at least 2 characters.';
    }
    if (!email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(email.trim())) {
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
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setApiError(err?.message || 'Registration failed. Please check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10 text-slate-100">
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
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
            <Activity className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Register Responder</h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Create your OpsPulse operator account to triage incidents &amp; runbooks
          </p>
        </div>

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

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="name" className="mb-1.5 block text-xs font-medium text-slate-300">
                Full Name
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: null }));
                  }}
                  placeholder="Alex Rivera"
                  aria-invalid={Boolean(fieldErrors.name)}
                  className={`w-full rounded-lg border bg-slate-950/90 py-2.5 pr-3 pl-9 text-sm text-slate-100 placeholder-slate-500 focus:outline-none ${
                    fieldErrors.name
                      ? 'border-rose-500/60 focus:border-rose-400'
                      : 'border-slate-800 focus:border-cyan-500/60'
                  }`}
                />
              </div>
              {fieldErrors.name ? (
                <p className="mt-1.5 text-xs text-rose-400">{fieldErrors.name}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium text-slate-300">
                Work Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: null }));
                  }}
                  placeholder="alex@opspulse.dev"
                  aria-invalid={Boolean(fieldErrors.email)}
                  className={`w-full rounded-lg border bg-slate-950/90 py-2.5 pr-3 pl-9 text-sm text-slate-100 placeholder-slate-500 focus:outline-none ${
                    fieldErrors.email
                      ? 'border-rose-500/60 focus:border-rose-400'
                      : 'border-slate-800 focus:border-cyan-500/60'
                  }`}
                />
              </div>
              {fieldErrors.email ? (
                <p className="mt-1.5 text-xs text-rose-400">{fieldErrors.email}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="reg-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="reg-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: null }));
                  }}
                  placeholder="Minimum 6 characters"
                  aria-invalid={Boolean(fieldErrors.password)}
                  className={`w-full rounded-lg border bg-slate-950/90 py-2.5 pr-3 pl-9 text-sm text-slate-100 placeholder-slate-500 focus:outline-none ${
                    fieldErrors.password
                      ? 'border-rose-500/60 focus:border-rose-400'
                      : 'border-slate-800 focus:border-cyan-500/60'
                  }`}
                />
              </div>
              {fieldErrors.password ? (
                <p className="mt-1.5 text-xs text-rose-400">{fieldErrors.password}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="role" className="mb-1.5 block text-xs font-medium text-slate-300">
                Operator Role
              </label>
              <div className="relative">
                <Shield
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <select
                  id="role"
                  name="role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950/90 py-2.5 pr-3 pl-9 text-sm text-slate-100 focus:border-cyan-500/60 focus:outline-none"
                >
                  <option value="engineer">On-Call Engineer</option>
                  <option value="lead">Incident Commander / Lead</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-400">
            Already registered?{' '}
            <Link to="/login" className="font-medium text-cyan-400 hover:text-cyan-300">
              Back to sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
