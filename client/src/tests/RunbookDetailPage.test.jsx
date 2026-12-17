import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RunbookDetailPage } from '../pages/RunbookDetailPage';

const SAMPLE_RUNBOOK = {
  _id: 'rb-1',
  title: 'Redis Cluster Failover & Connection Storm Recovery',
  service: 'session-cache',
  severityScope: 'SEV-1',
  summary: 'Stabilize Redis sentinel quorum and recover stalled session writes.',
  markdownBody: [
    '# Failover Overview',
    '## Detection Signals',
    '- Verify **quorum** status with `redis-cli info replication` before promotion.',
    '### Manual Failover',
    '```bash',
    'redis-cli -p 26379 sentinel failover mymaster',
    '```',
    '<script>window.__xssInjected = true;</script>',
  ].join('\n'),
  tags: ['redis', 'failover'],
  createdBy: { _id: 'u-1', name: 'Priya Nair' },
  updatedAt: new Date(Date.now() - 15 * 60_000).toISOString(),
  checklist: [
    {
      stepOrder: 2,
      title: 'Drain saturated client connections',
      command: 'redis-cli client kill type normal',
    },
    {
      stepOrder: 1,
      title: 'Check sentinel quorum health',
      command: 'redis-cli -p 26379 sentinel ckquorum mymaster',
    },
    {
      stepOrder: 3,
      title: 'Confirm application cache recovery',
      command: '',
    },
  ],
};

const LINKED_INCIDENTS = [
  {
    _id: 'inc-101',
    incidentKey: 'INC-101',
    title: 'Session cache eviction spike in US-East',
    severity: 'SEV-1',
    status: 'investigating',
    createdAt: new Date(Date.now() - 25 * 60_000).toISOString(),
    slaEvaluation: {
      status: 'at_risk',
      activeTarget: 'resolve',
      remainingMs: 14 * 60_000,
    },
  },
  {
    _id: 'inc-104',
    incidentKey: 'INC-104',
    title: 'Redis replica lag alert on cluster-b',
    severity: 'SEV-2',
    status: 'resolved',
    createdAt: new Date(Date.now() - 180 * 60_000).toISOString(),
    resolvedAt: new Date(Date.now() - 60 * 60_000).toISOString(),
    slaEvaluation: {
      status: 'met',
      activeTarget: 'completed',
      remainingMs: 120 * 60_000,
    },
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

function renderRunbookDetail(id = 'rb-1') {
  return render(
    <MemoryRouter initialEntries={[`/runbooks/${id}`]}>
      <Routes>
        <Route path="/runbooks/:id" element={<RunbookDetailPage />} />
        <Route path="/runbooks" element={<div>Runbook Library Route</div>} />
        <Route path="/incidents/:id" element={<div>Incident Detail Route</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('RunbookDetailPage', () => {
  const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalClipboardDescriptor) {
      Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor);
    } else {
      delete navigator.clipboard;
    }
  });

  it('tracks interactive session checklist progress (X / N steps checked) and copies CLI commands', async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/runbooks/rb-1')) {
        return jsonResponse({ runbook: SAMPLE_RUNBOOK, linkedIncidents: LINKED_INCIDENTS });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderRunbookDetail();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          name: 'Redis Cluster Failover & Connection Storm Recovery',
        })
      ).toBeInTheDocument();
    });

    expect(screen.getByText('0 / 3 steps checked')).toBeInTheDocument();

    const step1Checkbox = screen.getByRole('checkbox', {
      name: /check sentinel quorum health/i,
    });
    const step2Checkbox = screen.getByRole('checkbox', {
      name: /drain saturated client connections/i,
    });
    const step3Checkbox = screen.getByRole('checkbox', {
      name: /confirm application cache recovery/i,
    });

    await user.click(step1Checkbox);
    expect(screen.getByText('1 / 3 steps checked')).toBeInTheDocument();

    await user.click(step2Checkbox);
    await user.click(step3Checkbox);
    expect(screen.getByText('3 / 3 steps checked')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /reset/i }));
    expect(screen.getByText('0 / 3 steps checked')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /copy command for step 1/i }));
    await waitFor(() => {
      expect(screen.getByText('Copied')).toBeInTheDocument();
    });
    expect(writeTextMock).toHaveBeenCalledWith('redis-cli -p 26379 sentinel ckquorum mymaster');
  });

  it('renders Playbook Guide Markdown safely without executing raw HTML or script tags', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/runbooks/rb-1')) {
        return jsonResponse({ runbook: SAMPLE_RUNBOOK, linkedIncidents: LINKED_INCIDENTS });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    const { container } = renderRunbookDetail();

    await waitFor(() => {
      expect(screen.getByText('Playbook Guide')).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { name: 'Failover Overview' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Detection Signals' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Manual Failover' })).toBeInTheDocument();
    expect(screen.getByText('quorum').tagName).toBe('STRONG');
    expect(screen.getByText('redis-cli info replication').tagName).toBe('CODE');
    expect(
      screen.getByText('redis-cli -p 26379 sentinel failover mymaster').tagName
    ).toBe('CODE');

    // Script tags must be rendered as escaped plain text, never injected into DOM
    expect(container.querySelector('script')).toBeNull();
    expect(window.__xssInjected).toBeUndefined();
    expect(
      screen.getByText('<script>window.__xssInjected = true;</script>')
    ).toBeInTheDocument();
  });

  it('displays linkedIncidents table and supports deleting the runbook via ConfirmDialog', async () => {
    const user = userEvent.setup();

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      const target = String(url);
      const method = options.method || 'GET';

      if (target.includes('/runbooks/rb-1') && method === 'DELETE') {
        return jsonResponse({ message: 'Runbook deleted' });
      }
      if (target.includes('/runbooks/rb-1') && method === 'GET') {
        return jsonResponse({ runbook: SAMPLE_RUNBOOK, linkedIncidents: LINKED_INCIDENTS });
      }
      return Promise.reject(new Error(`Unexpected request: ${method} ${url}`));
    });

    renderRunbookDetail();

    await waitFor(() => {
      expect(screen.getByText('Linked Incidents (2)')).toBeInTheDocument();
    });

    expect(screen.getByText('INC-101')).toBeInTheDocument();
    expect(screen.getByText('Session cache eviction spike in US-East')).toBeInTheDocument();
    expect(screen.getByText('INC-104')).toBeInTheDocument();
    expect(screen.getByText('Redis replica lag alert on cluster-b')).toBeInTheDocument();

    const inspectLinks = screen.getAllByRole('link', { name: /inspect/i });
    expect(inspectLinks[0]).toHaveAttribute('href', '/incidents/inc-101');
    expect(inspectLinks[1]).toHaveAttribute('href', '/incidents/inc-104');

    const badges = screen.getAllByTestId('sla-timer-badge');
    expect(badges[0]).toHaveAttribute('data-sla-status', 'at_risk');
    expect(badges[1]).toHaveAttribute('data-sla-status', 'met');

    await user.click(screen.getByRole('button', { name: /delete runbook/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/will be unlinked automatically/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /delete runbook/i }));

    await waitFor(() => {
      expect(screen.getByText('Runbook Library Route')).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/runbooks/rb-1',
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});
