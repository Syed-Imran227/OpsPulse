import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RunbooksPage } from '../pages/RunbooksPage';

const SEEDED_RUNBOOKS = [
  {
    _id: 'rb-1',
    title: 'Redis Cluster Failover & Connection Storm Recovery',
    service: 'session-cache',
    severityScope: 'SEV-1',
    summary: 'Stabilize Redis sentinel quorum and flush stalled client connections.',
    markdownBody: '## Overview\nInspect sentinel state before manual failover.',
    tags: ['redis', 'failover', 'cache'],
    checklist: [
      { stepOrder: 1, title: 'Check sentinel quorum', command: 'redis-cli -p 26379 sentinel ckquorum mymaster' },
      { stepOrder: 2, title: 'Inspect client list', command: 'redis-cli client list | wc -l' },
    ],
    updatedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
  },
  {
    _id: 'rb-2',
    title: 'Checkout API Database Pool Saturation',
    service: 'checkout-api',
    severityScope: 'SEV-2',
    summary: 'Identify long-running locks and recycle saturated connection pools.',
    markdownBody: '## Triage\nCheck active pg_stat_activity locks.',
    tags: ['postgres', 'pool'],
    checklist: [
      { stepOrder: 1, title: 'Inspect active DB locks', command: 'psql -c "SELECT count(*) FROM pg_stat_activity;"' },
    ],
    updatedAt: new Date(Date.now() - 60 * 60_000).toISOString(),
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

function renderRunbooksPage() {
  return render(
    <MemoryRouter initialEntries={['/runbooks']}>
      <Routes>
        <Route path="/runbooks" element={<RunbooksPage />} />
        <Route path="/runbooks/:id" element={<div>Runbook Detail Route</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('RunbooksPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders runbook cards and triggers filtered listRunbooks queries by severity, search, and tag', async () => {
    const user = userEvent.setup({ delay: null });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.includes('/runbooks')) {
        const parsed = new URL(target, 'http://localhost');
        const severityScope = parsed.searchParams.get('severityScope');
        const q = parsed.searchParams.get('q');
        const tag = parsed.searchParams.get('tag');

        let filtered = SEEDED_RUNBOOKS;
        if (severityScope) {
          filtered = filtered.filter((rb) => rb.severityScope === severityScope);
        }
        if (q) {
          const term = q.toLowerCase();
          filtered = filtered.filter(
            (rb) =>
              rb.title.toLowerCase().includes(term) ||
              rb.summary.toLowerCase().includes(term) ||
              rb.service.toLowerCase().includes(term)
          );
        }
        if (tag) {
          filtered = filtered.filter((rb) => rb.tags.includes(tag));
        }

        return jsonResponse({
          items: filtered,
          pagination: { page: 1, limit: 12, total: filtered.length, totalPages: 1 },
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderRunbooksPage();

    await waitFor(() => {
      expect(
        screen.getByText('Redis Cluster Failover & Connection Storm Recovery')
      ).toBeInTheDocument();
    });

    expect(screen.getByText('Checkout API Database Pool Saturation')).toBeInTheDocument();
    expect(screen.getByText('2 playbooks')).toBeInTheDocument();
    expect(screen.getByText('2 steps')).toBeInTheDocument();
    expect(screen.getByText('1 step')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/filter by severity scope/i), 'SEV-1');

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('severityScope=SEV-1'),
        expect.objectContaining({ method: 'GET' })
      );
    });
    expect(screen.queryByText('Checkout API Database Pool Saturation')).not.toBeInTheDocument();
    expect(screen.getByText('1 playbook')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/search runbooks/i), 'sentinel');

    await waitFor(
      () => {
        const calls = fetchSpy.mock.calls.map(([u]) => String(u));
        expect(
          calls.some((u) => u.includes('severityScope=SEV-1') && u.includes('q=sentinel'))
        ).toBe(true);
      },
      { timeout: 2000 }
    );

    await user.click(screen.getByRole('button', { name: '#failover' }));

    await waitFor(
      () => {
        const calls = fetchSpy.mock.calls.map(([u]) => String(u));
        expect(calls.some((u) => u.includes('tag=failover'))).toBe(true);
      },
      { timeout: 2000 }
    );
  });

  it('opens RunbookFormModal, validates required fields, adds checklist steps, and submits createRunbook', async () => {
    const user = userEvent.setup({ delay: null });
    let runbooksList = [...SEEDED_RUNBOOKS];

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
      const target = String(url);
      const method = options.method || 'GET';

      if (target.includes('/runbooks') && method === 'POST') {
        const payload = JSON.parse(options.body);
        const created = {
          _id: 'rb-3',
          ...payload,
          updatedAt: new Date().toISOString(),
        };
        runbooksList = [created, ...runbooksList];
        return jsonResponse({ runbook: created }, 201);
      }

      if (target.includes('/runbooks') && method === 'GET') {
        return jsonResponse({
          items: runbooksList,
          pagination: { page: 1, limit: 12, total: runbooksList.length, totalPages: 1 },
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${method} ${url}`));
    });

    renderRunbooksPage();

    await waitFor(() => {
      expect(
        screen.getByText('Redis Cluster Failover & Connection Storm Recovery')
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new runbook/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Create Operational Runbook')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /create runbook/i }));
    expect(within(dialog).getByText('Title must be at least 3 characters.')).toBeInTheDocument();
    expect(within(dialog).getByText('Service must be at least 2 characters.')).toBeInTheDocument();
    expect(within(dialog).getByText('Summary must be at least 5 characters.')).toBeInTheDocument();
    expect(within(dialog).getByText('Runbook body must be at least 10 characters.')).toBeInTheDocument();

    const rbTitle = within(dialog).getByLabelText(/runbook title/i);
    const rbService = within(dialog).getByLabelText(/target service/i);
    const rbSummary = within(dialog).getByLabelText(/operational summary/i);
    const rbTags = within(dialog).getByLabelText(/tags/i);
    const rbMarkdown = within(dialog).getByLabelText(/playbook guide/i);

    await user.click(rbTitle);
    await user.paste('Kafka Consumer Lag Recovery');
    await user.click(rbService);
    await user.paste('event-ingestor');
    await user.selectOptions(within(dialog).getByLabelText(/severity scope/i), 'SEV-2');
    await user.click(rbSummary);
    await user.paste('Diagnose consumer group rebalance storms and reset stalled partitions.');
    await user.click(rbTags);
    await user.paste('kafka, consumer-lag, kafka');
    await user.click(rbMarkdown);
    await user.paste('## Detection\n- Inspect partition consumer lag across brokers.');

    const addStepButton = within(dialog).getByRole('button', { name: /add step/i });
    await user.click(addStepButton);
    await user.click(addStepButton);

    expect(within(dialog).getByText('Remediation Checklist (2)')).toBeInTheDocument();

    const stepTitleInputs = within(dialog).getAllByLabelText(/step title/i);
    const stepCommandInputs = within(dialog).getAllByLabelText(/cli command/i);

    await user.click(stepTitleInputs[0]);
    await user.paste('Inspect consumer group lag');
    await user.click(stepCommandInputs[0]);
    await user.paste('kafka-consumer-groups.sh --describe --group event-ingestor');
    await user.click(stepTitleInputs[1]);
    await user.paste('Roll stalled ingestor pods');
    await user.click(stepCommandInputs[1]);
    await user.paste('kubectl rollout restart deploy/event-ingestor -n prod');

    await user.click(within(dialog).getByRole('button', { name: /create runbook/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const postCall = fetchSpy.mock.calls.find(
      ([u, opts]) => String(u).includes('/runbooks') && opts?.method === 'POST'
    );
    expect(postCall).toBeDefined();
    expect(postCall[0]).toBe('/api/runbooks');
    expect(JSON.parse(postCall[1].body)).toEqual({
      title: 'Kafka Consumer Lag Recovery',
      service: 'event-ingestor',
      severityScope: 'SEV-2',
      summary: 'Diagnose consumer group rebalance storms and reset stalled partitions.',
      markdownBody: '## Detection\n- Inspect partition consumer lag across brokers.',
      tags: ['kafka', 'consumer-lag'],
      checklist: [
        {
          stepOrder: 1,
          title: 'Inspect consumer group lag',
          command: 'kafka-consumer-groups.sh --describe --group event-ingestor',
        },
        {
          stepOrder: 2,
          title: 'Roll stalled ingestor pods',
          command: 'kubectl rollout restart deploy/event-ingestor -n prod',
        },
      ],
    });

    await waitFor(() => {
      expect(screen.getByText('Kafka Consumer Lag Recovery')).toBeInTheDocument();
    });
    expect(screen.getByText('3 playbooks')).toBeInTheDocument();
  });
});
