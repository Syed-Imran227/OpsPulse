import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IncidentDetailPage } from '../pages/IncidentDetailPage';

const BASE_CREATED = new Date(Date.now() - 45 * 60_000).toISOString();

function makeIncident(overrides = {}) {
  return {
    _id: 'inc-101',
    incidentKey: 'INC-101',
    title: 'Checkout payment gateway timeout',
    description: 'Upstream payment processor returning 504 gateway timeouts on card capture.',
    service: 'checkout-api',
    environment: 'production',
    severity: 'SEV-1',
    status: 'investigating',
    assignee: { _id: 'u-1', name: 'Priya Nair', role: 'lead' },
    reporter: { _id: 'u-2', name: 'Alex Rivera', role: 'engineer' },
    linkedRunbook: {
      _id: 'rb-1',
      title: 'Checkout Failover Playbook',
      service: 'checkout-api',
      severityScope: 'SEV-1',
      summary: 'Shift payment traffic to secondary gateway region and drain unhealthy pods.',
      checklist: [
        {
          stepOrder: 1,
          title: 'Inspect gateway error rate',
          command: 'kubectl logs deploy/checkout-api --tail=100',
        },
      ],
    },
    createdAt: BASE_CREATED,
    updatedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    acknowledgedAt: new Date(Date.now() - 35 * 60_000).toISOString(),
    slaTargets: {
      ackMinutes: 15,
      resolveMinutes: 120,
      ackDueAt: new Date(Date.now() - 30 * 60_000).toISOString(),
      resolveDueAt: new Date(Date.now() + 75 * 60_000).toISOString(),
    },
    slaEvaluation: {
      status: 'on_track',
      activeTarget: 'resolve',
      remainingMs: 75 * 60_000,
    },
    ...overrides,
  };
}

const INITIAL_EVENTS = [
  {
    _id: 'ev-1',
    eventType: 'created',
    message: 'Incident INC-101 declared for checkout-api (SEV-1)',
    actor: { _id: 'u-2', name: 'Alex Rivera' },
    createdAt: BASE_CREATED,
  },
  {
    _id: 'ev-2',
    eventType: 'status_changed',
    message: 'Status changed from open to investigating',
    actor: { _id: 'u-1', name: 'Priya Nair' },
    createdAt: new Date(Date.now() - 35 * 60_000).toISOString(),
  },
];

function jsonResponse(data, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

function renderIncidentDetail(id = 'inc-101') {
  return render(
    <MemoryRouter initialEntries={[`/incidents/${id}`]}>
      <Routes>
        <Route path="/incidents/:id" element={<IncidentDetailPage />} />
        <Route path="/incidents" element={<div>Incident Queue Route</div>} />
        <Route path="/runbooks/:id" element={<div>Runbook Detail Route</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('IncidentDetailPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders incident metadata, linked runbook preview, and TimelineFeed events', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.includes('/incidents/inc-101')) {
        return jsonResponse({ incident: makeIncident(), events: INITIAL_EVENTS });
      }
      if (target.includes('/auth/users')) {
        return jsonResponse({
          users: [
            { _id: 'u-1', name: 'Priya Nair', role: 'lead' },
            { _id: 'u-2', name: 'Alex Rivera', role: 'engineer' },
          ],
        });
      }
      if (target.includes('/runbooks')) {
        return jsonResponse({
          items: [{ _id: 'rb-1', title: 'Checkout Failover Playbook', service: 'checkout-api' }],
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderIncidentDetail();

    await waitFor(() => {
      expect(screen.getByText('Checkout payment gateway timeout')).toBeInTheDocument();
    });

    expect(screen.getByText('INC-101')).toBeInTheDocument();
    expect(screen.getAllByText('SEV-1').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByLabelText(/^severity$/i)).toHaveValue('SEV-1');
    expect(screen.getByText('Investigating')).toBeInTheDocument();
    expect(screen.getByText('production')).toBeInTheDocument();
    const metadataSection = screen
      .getByRole('heading', { name: /sla & audit metadata/i })
      .closest('section');
    expect(within(metadataSection).getByText('Alex Rivera')).toBeInTheDocument();
    expect(screen.getByTestId('sla-timer-badge')).toHaveAttribute('data-sla-status', 'on_track');

    expect(
      screen.getByText('Upstream payment processor returning 504 gateway timeouts on card capture.')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Checkout Failover Playbook' })).toBeInTheDocument();
    expect(screen.getByText(/Inspect gateway error rate/i)).toBeInTheDocument();

    expect(screen.getByText('Incident Timeline')).toBeInTheDocument();
    expect(screen.getByText('2 events')).toBeInTheDocument();
    expect(
      screen.getByText('Incident INC-101 declared for checkout-api (SEV-1)')
    ).toBeInTheDocument();
    expect(screen.getByText('Status changed from open to investigating')).toBeInTheDocument();
  });

  it('reveals resolutionSummary on Resolve Incident click and submits updateIncident', async () => {
    const user = userEvent.setup({ delay: null });
    let currentIncident = makeIncident();
    let currentEvents = [...INITIAL_EVENTS];

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      const target = String(url);
      const method = options.method || 'GET';

      if (target.includes('/incidents/inc-101') && method === 'PATCH') {
        const body = JSON.parse(options.body);
        currentIncident = makeIncident({
          ...body,
          status: 'resolved',
          resolvedAt: new Date().toISOString(),
          slaEvaluation: {
            status: 'met',
            activeTarget: 'completed',
            remainingMs: 60 * 60_000,
          },
        });
        currentEvents = [
          ...currentEvents,
          {
            _id: 'ev-3',
            eventType: 'status_changed',
            message: 'Status changed from investigating to resolved',
            actor: { _id: 'u-1', name: 'Priya Nair' },
            createdAt: new Date().toISOString(),
          },
        ];
        return jsonResponse({ incident: currentIncident });
      }

      if (target.includes('/incidents/inc-101') && method === 'GET') {
        return jsonResponse({ incident: currentIncident, events: currentEvents });
      }
      if (target.includes('/auth/users')) {
        return jsonResponse({ users: [{ _id: 'u-1', name: 'Priya Nair', role: 'lead' }] });
      }
      if (target.includes('/runbooks')) {
        return jsonResponse({ items: [] });
      }
      return Promise.reject(new Error(`Unexpected request: ${method} ${url}`));
    });

    renderIncidentDetail();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /resolve incident/i })).toBeInTheDocument();
    });

    expect(screen.queryByLabelText(/resolution summary/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /resolve incident/i }));

    const summaryInput = screen.getByLabelText(/resolution summary/i);
    expect(summaryInput).toBeInTheDocument();

    const summaryText =
      'Failed over payment traffic to eu-west-1 and verified 0% 504 errors for 15 minutes.';
    await user.click(summaryInput);
    await user.paste(summaryText);
    await user.click(screen.getByRole('button', { name: /confirm resolution/i }));

    await waitFor(() => {
      expect(screen.getByText(summaryText)).toBeInTheDocument();
    });

    const patchCall = fetchSpy.mock.calls.find(
      ([u, opts]) => String(u).includes('/incidents/inc-101') && opts?.method === 'PATCH'
    );
    expect(patchCall).toBeDefined();
    expect(patchCall[0]).toBe('/api/incidents/inc-101');
    expect(JSON.parse(patchCall[1].body)).toEqual({
      status: 'resolved',
      resolutionSummary: summaryText,
    });

    const headerSection = screen
      .getByRole('heading', { name: 'Checkout payment gateway timeout' })
      .closest('section');
    expect(within(headerSection).getByText('Resolved')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resolve incident/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('sla-timer-badge')).toHaveAttribute('data-sla-status', 'met');
  });

  it('adds a triage note via addIncidentNote and appends it to TimelineFeed', async () => {
    const user = userEvent.setup({ delay: null });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      const target = String(url);
      const method = options.method || 'GET';

      if (target.endsWith('/incidents/inc-101/notes') && method === 'POST') {
        const body = JSON.parse(options.body);
        return jsonResponse(
          {
            event: {
              _id: 'ev-note-1',
              eventType: 'note_added',
              message: body.message,
              actor: { _id: 'u-2', name: 'Demo On-Call Engineer' },
              createdAt: new Date().toISOString(),
            },
          },
          201
        );
      }

      if (target.includes('/incidents/inc-101') && method === 'GET') {
        return jsonResponse({ incident: makeIncident(), events: INITIAL_EVENTS });
      }
      if (target.includes('/auth/users')) {
        return jsonResponse({ users: [] });
      }
      if (target.includes('/runbooks')) {
        return jsonResponse({ items: [] });
      }
      return Promise.reject(new Error(`Unexpected request: ${method} ${url}`));
    });

    renderIncidentDetail();

    await waitFor(() => {
      expect(screen.getByLabelText(/add triage note/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /add triage note/i }));
    expect(screen.getByText('Enter a triage note before posting.')).toBeInTheDocument();

    const noteInput = screen.getByLabelText(/add triage note/i);
    await user.click(noteInput);
    await user.paste('Scaled read replicas to 6 nodes; gateway error rate dropping.');
    await user.click(screen.getByRole('button', { name: /add triage note/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Scaled read replicas to 6 nodes; gateway error rate dropping.')
      ).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/incidents/inc-101/notes',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          message: 'Scaled read replicas to 6 nodes; gateway error rate dropping.',
        }),
      })
    );
    expect(screen.getByText('3 events')).toBeInTheDocument();
    expect(noteInput).toHaveValue('');
  });

  it('opens ConfirmDialog on Delete click, calls deleteIncident, and navigates to /incidents', async () => {
    const user = userEvent.setup({ delay: null });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      const target = String(url);
      const method = options.method || 'GET';

      if (target.includes('/incidents/inc-101') && method === 'DELETE') {
        return jsonResponse({ message: 'Incident deleted' });
      }
      if (target.includes('/incidents/inc-101') && method === 'GET') {
        return jsonResponse({ incident: makeIncident(), events: INITIAL_EVENTS });
      }
      if (target.includes('/auth/users')) {
        return jsonResponse({ users: [] });
      }
      if (target.includes('/runbooks')) {
        return jsonResponse({ items: [] });
      }
      return Promise.reject(new Error(`Unexpected request: ${method} ${url}`));
    });

    renderIncidentDetail();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^delete$/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^delete$/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Delete INC-101?')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /delete incident/i }));

    await waitFor(() => {
      expect(screen.getByText('Incident Queue Route')).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/incidents/inc-101',
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});
