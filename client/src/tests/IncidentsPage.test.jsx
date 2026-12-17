import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IncidentsPage } from '../pages/IncidentsPage';

const SEEDED_INCIDENTS = [
  {
    _id: 'inc-101',
    incidentKey: 'INC-101',
    title: 'Elevated 5xx errors in checkout-api',
    description: 'Spike in HTTP 502 responses across checkout nodes.',
    service: 'checkout-api',
    environment: 'production',
    severity: 'SEV-1',
    status: 'investigating',
    assignee: { _id: 'u-1', name: 'Priya Nair', role: 'lead' },
    updatedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    createdAt: new Date(Date.now() - 30 * 60_000).toISOString(),
    slaEvaluation: {
      status: 'at_risk',
      activeTarget: 'resolve',
      remainingMs: 18 * 60_000,
    },
  },
  {
    _id: 'inc-102',
    incidentKey: 'INC-102',
    title: 'Auth token latency spike in auth-gateway',
    description: 'p95 latency exceeded 900ms during peak login traffic.',
    service: 'auth-gateway',
    environment: 'staging',
    severity: 'SEV-2',
    status: 'open',
    assignee: null,
    updatedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    createdAt: new Date(Date.now() - 8 * 60_000).toISOString(),
    slaEvaluation: {
      status: 'on_track',
      activeTarget: 'ack',
      remainingMs: 22 * 60_000,
    },
  },
];

const SEEDED_USERS = [
  { _id: 'u-1', name: 'Priya Nair', role: 'lead' },
  { _id: 'u-2', name: 'Alex Rivera', role: 'engineer' },
];

const SEEDED_RUNBOOKS = [
  { _id: 'rb-1', title: 'Checkout Failover Playbook', service: 'checkout-api' },
  { _id: 'rb-2', title: 'Redis Connection Recovery', service: 'session-cache' },
];

function jsonResponse(data, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

function renderIncidentsPage() {
  return render(
    <MemoryRouter initialEntries={['/incidents']}>
      <Routes>
        <Route path="/incidents" element={<IncidentsPage />} />
        <Route path="/incidents/:id" element={<div>Incident Detail Route</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('IncidentsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads and renders the seeded incidents table with badges and pagination', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/incidents')) {
        return jsonResponse({
          items: SEEDED_INCIDENTS,
          pagination: { page: 1, limit: 15, total: 2, totalPages: 1 },
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderIncidentsPage();

    await waitFor(() => {
      expect(screen.getByText('INC-101')).toBeInTheDocument();
    });

    expect(screen.getByText('Elevated 5xx errors in checkout-api')).toBeInTheDocument();
    expect(screen.getByText('checkout-api')).toBeInTheDocument();
    expect(screen.getByText('Priya Nair')).toBeInTheDocument();

    expect(screen.getByText('INC-102')).toBeInTheDocument();
    expect(screen.getByText('Auth token latency spike in auth-gateway')).toBeInTheDocument();
    expect(screen.getByText('Unassigned')).toBeInTheDocument();

    expect(screen.getByText('2 matching incidents')).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 1 · 2 total/i)).toBeInTheDocument();

    const badges = screen.getAllByTestId('sla-timer-badge');
    expect(badges[0]).toHaveAttribute('data-sla-status', 'at_risk');
    expect(badges[1]).toHaveAttribute('data-sla-status', 'on_track');

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/incidents?page=1&limit=15&sort=-createdAt'),
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('triggers listIncidents when applying search, status, and severity filters', async () => {
    const user = userEvent.setup({ delay: null });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.includes('/incidents')) {
        const parsed = new URL(target, 'http://localhost');
        const status = parsed.searchParams.get('status');
        const severity = parsed.searchParams.get('severity');
        const q = parsed.searchParams.get('q');

        let filtered = SEEDED_INCIDENTS;
        if (status) {
          filtered = filtered.filter((item) => item.status === status);
        }
        if (severity) {
          filtered = filtered.filter((item) => item.severity === severity);
        }
        if (q) {
          const term = q.toLowerCase();
          filtered = filtered.filter(
            (item) =>
              item.title.toLowerCase().includes(term) ||
              item.incidentKey.toLowerCase().includes(term)
          );
        }

        return jsonResponse({
          items: filtered,
          pagination: { page: 1, limit: 15, total: filtered.length, totalPages: 1 },
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderIncidentsPage();

    await waitFor(() => {
      expect(screen.getByText('INC-101')).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText(/^status filter$/i), 'open');

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('status=open'),
        expect.objectContaining({ method: 'GET' })
      );
    });
    expect(screen.queryByText('INC-101')).not.toBeInTheDocument();
    expect(screen.getByText('INC-102')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/^severity filter$/i), 'SEV-2');

    await waitFor(() => {
      const calls = fetchSpy.mock.calls.map(([u]) => String(u));
      expect(calls.some((u) => u.includes('status=open') && u.includes('severity=SEV-2'))).toBe(true);
    });

    await user.type(screen.getByLabelText(/^search incidents$/i), 'latency');

    await waitFor(
      () => {
        const calls = fetchSpy.mock.calls.map(([u]) => String(u));
        expect(
          calls.some(
            (u) =>
              u.includes('status=open') &&
              u.includes('severity=SEV-2') &&
              u.includes('q=latency')
          )
        ).toBe(true);
      },
      { timeout: 2000 }
    );
    expect(screen.getByText('1 matching incidents')).toBeInTheDocument();
  });

  it('opens Declare Incident modal, validates short title/description, and creates a new incident', async () => {
    const user = userEvent.setup({ delay: null });
    let incidentsList = [...SEEDED_INCIDENTS];

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      const target = String(url);
      const method = options.method || 'GET';

      if (target.includes('/auth/users')) {
        return jsonResponse({ users: SEEDED_USERS });
      }
      if (target.includes('/runbooks')) {
        return jsonResponse({ items: SEEDED_RUNBOOKS });
      }
      if (target.includes('/incidents') && method === 'POST') {
        const payload = JSON.parse(options.body);
        const created = {
          _id: 'inc-109',
          incidentKey: 'INC-109',
          title: payload.title,
          description: payload.description,
          service: payload.service,
          environment: payload.environment,
          severity: payload.severity,
          status: 'open',
          assignee: payload.assignee ? { _id: payload.assignee, name: 'Alex Rivera' } : null,
          updatedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          slaEvaluation: {
            status: 'on_track',
            activeTarget: 'ack',
            remainingMs: 15 * 60_000,
          },
        };
        incidentsList = [created, ...incidentsList];
        return jsonResponse({ incident: created }, 201);
      }
      if (target.includes('/incidents') && method === 'GET') {
        return jsonResponse({
          items: incidentsList,
          pagination: { page: 1, limit: 15, total: incidentsList.length, totalPages: 1 },
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${method} ${url}`));
    });

    renderIncidentsPage();

    await waitFor(() => {
      expect(screen.getByText('INC-101')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /declare incident/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: /declare incident/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(within(dialog).getByLabelText(/responder assignee/i)).toBeEnabled();
      expect(within(dialog).getByLabelText(/linked runbook/i)).toBeEnabled();
    });

    await user.type(within(dialog).getByLabelText(/incident title/i), 'ab');
    await user.type(within(dialog).getByLabelText(/affected service/i), 'x');
    await user.type(within(dialog).getByLabelText(/impact & symptoms/i), 'down');

    await user.click(within(dialog).getByRole('button', { name: /declare incident/i }));

    expect(within(dialog).getByText('Title must be at least 3 characters.')).toBeInTheDocument();
    expect(within(dialog).getByText('Description must be at least 5 characters.')).toBeInTheDocument();
    expect(within(dialog).getByText('Service name must be at least 2 characters.')).toBeInTheDocument();

    const postCallsBeforeFix = fetchSpy.mock.calls.filter(
      ([u, opts]) => String(u).includes('/incidents') && opts?.method === 'POST'
    );
    expect(postCallsBeforeFix).toHaveLength(0);

    const titleInput = within(dialog).getByLabelText(/incident title/i);
    const serviceInput = within(dialog).getByLabelText(/affected service/i);
    const descInput = within(dialog).getByLabelText(/impact & symptoms/i);

    await user.clear(titleInput);
    await user.click(titleInput);
    await user.paste('Redis connection pool exhausted');
    await user.clear(serviceInput);
    await user.click(serviceInput);
    await user.paste('session-cache');
    await user.selectOptions(within(dialog).getByLabelText(/severity/i), 'SEV-1');
    await user.clear(descInput);
    await user.click(descInput);
    await user.paste('Cache hit ratio dropped to zero across US-East clusters.');
    await user.selectOptions(within(dialog).getByLabelText(/responder assignee/i), 'u-2');
    await user.selectOptions(within(dialog).getByLabelText(/linked runbook/i), 'rb-2');

    await user.click(within(dialog).getByRole('button', { name: /declare incident/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const postCall = fetchSpy.mock.calls.find(
      ([u, opts]) => String(u).includes('/incidents') && opts?.method === 'POST'
    );
    expect(postCall).toBeDefined();
    expect(postCall[0]).toBe('/api/incidents');
    expect(JSON.parse(postCall[1].body)).toEqual({
      title: 'Redis connection pool exhausted',
      description: 'Cache hit ratio dropped to zero across US-East clusters.',
      service: 'session-cache',
      environment: 'production',
      severity: 'SEV-1',
      assignee: 'u-2',
      linkedRunbook: 'rb-2',
    });

    await waitFor(() => {
      expect(screen.getByText('INC-109')).toBeInTheDocument();
    });
    expect(screen.getByText('Redis connection pool exhausted')).toBeInTheDocument();
  });
});
