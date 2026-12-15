import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOKEN_STORAGE_KEY } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';

function renderLogin(initialEntries = ['/login']) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<div>Operations Command Center</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('renders email/password fields and the Demo Engineer Login button', () => {
    renderLogin();

    expect(screen.getByLabelText(/work email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /demo engineer login/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in to console/i })).toBeInTheDocument();
  });

  it('displays inline validation errors for empty/invalid inputs without calling fetch', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    renderLogin();

    await user.click(screen.getByRole('button', { name: /sign in to console/i }));

    expect(screen.getByText(/email address is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/work email/i), 'not-an-email');
    await user.type(screen.getByLabelText(/password/i), '123');
    await user.click(screen.getByRole('button', { name: /sign in to console/i }));

    expect(screen.getByText(/enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password must be at least 6 characters/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('logs in via Demo Engineer Login button, persists token, and navigates to dashboard', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token: 'demo-jwt-token',
          user: {
            id: 'u-demo',
            name: 'Demo On-Call Engineer',
            email: 'demo@opspulse.dev',
            role: 'engineer',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderLogin();

    await user.click(screen.getByRole('button', { name: /demo engineer login/i }));

    await waitFor(() => {
      expect(screen.getByText('Operations Command Center')).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/auth/demo',
      expect.objectContaining({ method: 'POST' })
    );
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('demo-jwt-token');
  });

  it('submits email/password credentials and navigates on success', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token: 'operator-jwt-token',
          user: {
            id: 'u-1',
            name: 'Priya Nair',
            email: 'oncall@opspulse.dev',
            role: 'lead',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderLogin();

    await user.type(screen.getByLabelText(/work email/i), 'oncall@opspulse.dev');
    await user.type(screen.getByLabelText(/password/i), 'SecretPass123!');
    await user.click(screen.getByRole('button', { name: /sign in to console/i }));

    await waitFor(() => {
      expect(screen.getByText('Operations Command Center')).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          email: 'oncall@opspulse.dev',
          password: 'SecretPass123!',
        }),
      })
    );
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('operator-jwt-token');
  });

  it('displays normalized API error banner when demo login or credentials login fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
          },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderLogin();

    await user.type(screen.getByLabelText(/work email/i), 'wrong@opspulse.dev');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass123');
    await user.click(screen.getByRole('button', { name: /sign in to console/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Invalid email or password');
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });
});
