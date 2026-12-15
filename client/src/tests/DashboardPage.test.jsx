import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from '../pages/DashboardPage';

function renderDashboard() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/incidents/:id" element={<div>Incident Detail Route</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches analytics summary and recent incidents and renders KPI cards & queue rows', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/analytics/summary')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              totals: {
                all: 8,
                active: 5,
                resolved: 3,
                breachedActive: 1,
                atRiskActive: 2,
              },
              slaComplianceRate: 83.3,
              avgMttrMinutes: 75,
              bySeverity: {
                'SEV-1': 2,
                'SEV-2': 3,
                'SEV-3': 2,
                'SEV-4': 1,
              },
              byStatus: {
                open: 2,
                investigating: 2,
                mitigated: 1,
                resolved: 3,
              },
              topServices: [
                { service: 'checkout-api', count: 3 },
                { service: 'auth-gateway', count: 2 },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }

      if (String(url).includes('/incidents')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [
                {
                  _id: 'inc-101',
                  incidentKey: 'INC-101',
                  title: 'Elevated 5xx errors in checkout-api',
                  service: 'checkout-api',
                  environment: 'production',
                  severity: 'SEV-1',
                  status: 'investigating',
                  createdAt: new Date(Date.now() - 30 * 60_000).toISOString(),
                  slaEvaluation: {
                    status: 'at_risk',
                    remainingMs: 18 * 60_000,
                  },
                },
              ],
              pagination: { page: 1, limit: 6, total: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }

      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('INC-101')).toBeInTheDocument();
    });

    expect(screen.getByText('Elevated 5xx errors in checkout-api')).toBeInTheDocument();
    expect(screen.getByText('83.3%')).toBeInTheDocument();
    expect(screen.getByText('1h 15m')).toBeInTheDocument();
    expect(screen.getByTestId('sla-timer-badge')).toHaveAttribute('data-sla-status', 'at_risk');
  });

  it('displays an error alert banner when the telemetry API fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Database connection unavailable',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    renderDashboard();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Database connection unavailable');
    expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument();
  });
});
