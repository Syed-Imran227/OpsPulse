import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SlaTimerBadge } from '../components/SlaTimerBadge';
import { evaluateSla } from '../utils/sla';

const BASE_CREATED = '2026-12-15T12:00:00.000Z';
const BASE_ACK_DUE = '2026-12-15T12:15:00.000Z'; // 15-minute SEV-1 ack window
const BASE_DUE = '2026-12-15T14:00:00.000Z'; // 120-minute SEV-1 resolve window

describe('SlaTimerBadge', () => {
  it('renders on_track state when acknowledged and plenty of resolve window remains', () => {
    const incident = {
      severity: 'SEV-1',
      status: 'investigating',
      createdAt: BASE_CREATED,
      acknowledgedAt: '2026-12-15T12:05:00.000Z',
      slaTargets: {
        ackMinutes: 15,
        resolveMinutes: 120,
        ackDueAt: BASE_ACK_DUE,
        resolveDueAt: BASE_DUE,
      },
    };

    const now = new Date('2026-12-15T12:30:00.000Z').getTime(); // 90m left
    render(<SlaTimerBadge incident={incident} now={now} />);

    const badge = screen.getByTestId('sla-timer-badge');
    expect(badge).toHaveAttribute('data-sla-status', 'on_track');
    expect(badge).toHaveAttribute('data-sla-target', 'resolve');
    expect(badge).toHaveTextContent('On Track · 1h 30m left');
    expect(badge.className).toContain('emerald');
  });

  it('renders at_risk state when acknowledged and remaining resolve time is within the last 25%', () => {
    const incident = {
      severity: 'SEV-1',
      status: 'investigating',
      createdAt: BASE_CREATED,
      acknowledgedAt: '2026-12-15T12:05:00.000Z',
      slaTargets: {
        ackMinutes: 15,
        resolveMinutes: 120,
        ackDueAt: BASE_ACK_DUE,
        resolveDueAt: BASE_DUE,
      },
    };

    const now = new Date('2026-12-15T13:45:00.000Z').getTime(); // 15m left (<= 30m threshold)
    render(<SlaTimerBadge incident={incident} now={now} />);

    const badge = screen.getByTestId('sla-timer-badge');
    expect(badge).toHaveAttribute('data-sla-status', 'at_risk');
    expect(badge).toHaveAttribute('data-sla-target', 'resolve');
    expect(badge).toHaveTextContent('At Risk · 15m left');
    expect(badge.className).toContain('amber');
  });

  it('tracks ackDueAt for open unacknowledged incidents across on_track, at_risk, and breached', () => {
    const baseOpenIncident = {
      severity: 'SEV-1',
      status: 'open',
      createdAt: BASE_CREATED,
      acknowledgedAt: null,
      slaTargets: {
        ackMinutes: 15,
        resolveMinutes: 120,
        ackDueAt: BASE_ACK_DUE,
        resolveDueAt: BASE_DUE,
      },
    };

    // 10m remaining of 15m ack window -> on_track
    const onTrackNow = new Date('2026-12-15T12:05:00.000Z').getTime();
    const { rerender } = render(
      <SlaTimerBadge
        incident={{
          ...baseOpenIncident,
          slaEvaluation: { status: 'on_track', activeTarget: 'ack', ackDueAt: BASE_ACK_DUE, resolveDueAt: BASE_DUE },
        }}
        now={onTrackNow}
      />
    );
    let badge = screen.getByTestId('sla-timer-badge');
    expect(badge).toHaveAttribute('data-sla-status', 'on_track');
    expect(badge).toHaveAttribute('data-sla-target', 'ack');
    expect(badge).toHaveTextContent('Ack · 10m left');

    // 3m remaining of 15m ack window (20% <= 25%) -> at_risk against ackDueAt
    const atRiskNow = new Date('2026-12-15T12:12:00.000Z').getTime();
    const atRiskEval = evaluateSla(baseOpenIncident, atRiskNow);
    expect(atRiskEval.activeTarget).toBe('ack');
    expect(atRiskEval.status).toBe('at_risk');
    expect(atRiskEval.remainingMs).toBe(3 * 60_000);
    expect(atRiskEval.percentElapsed).toBe(80);

    rerender(<SlaTimerBadge incident={baseOpenIncident} now={atRiskNow} />);
    badge = screen.getByTestId('sla-timer-badge');
    expect(badge).toHaveAttribute('data-sla-status', 'at_risk');
    expect(badge).toHaveAttribute('data-sla-target', 'ack');
    expect(badge).toHaveTextContent('Ack At Risk · 3m left');
    expect(badge).toHaveAttribute('title', expect.stringContaining('Acknowledgement SLA target'));

    // 10m past ackDueAt (12:25 while resolveDueAt is still 14:00) -> breached against ackDueAt
    const breachedNow = new Date('2026-12-15T12:25:00.000Z').getTime();
    rerender(<SlaTimerBadge incident={baseOpenIncident} now={breachedNow} />);
    badge = screen.getByTestId('sla-timer-badge');
    expect(badge).toHaveAttribute('data-sla-status', 'breached');
    expect(badge).toHaveAttribute('data-sla-target', 'ack');
    expect(badge).toHaveTextContent('Ack Breached +10m');
  });

  it('renders breached state when active incident exceeds resolveDueAt', () => {
    const incident = {
      severity: 'SEV-1',
      status: 'investigating',
      createdAt: BASE_CREATED,
      acknowledgedAt: '2026-12-15T12:05:00.000Z',
      slaTargets: {
        ackMinutes: 15,
        resolveMinutes: 120,
        ackDueAt: BASE_ACK_DUE,
        resolveDueAt: BASE_DUE,
      },
    };

    const now = new Date('2026-12-15T14:42:00.000Z').getTime(); // 42m overdue
    render(<SlaTimerBadge incident={incident} now={now} />);

    const badge = screen.getByTestId('sla-timer-badge');
    expect(badge).toHaveAttribute('data-sla-status', 'breached');
    expect(badge).toHaveTextContent('Breached +42m');
    expect(badge.className).toContain('rose');
  });

  it('renders met state when incident resolved before resolveDueAt', () => {
    const incident = {
      severity: 'SEV-1',
      status: 'resolved',
      createdAt: BASE_CREATED,
      acknowledgedAt: '2026-12-15T12:05:00.000Z',
      resolvedAt: '2026-12-15T13:30:00.000Z', // 30m spare
      slaTargets: {
        ackMinutes: 15,
        resolveMinutes: 120,
        ackDueAt: BASE_ACK_DUE,
        resolveDueAt: BASE_DUE,
      },
    };

    render(<SlaTimerBadge incident={incident} now={new Date('2026-12-15T15:00:00.000Z').getTime()} />);

    const badge = screen.getByTestId('sla-timer-badge');
    expect(badge).toHaveAttribute('data-sla-status', 'met');
    expect(badge).toHaveTextContent('SLA Met · 30m spare');
    expect(badge.className).toContain('emerald');
  });

  it('renders breached_resolved state when incident resolved after resolveDueAt', () => {
    const incident = {
      severity: 'SEV-1',
      status: 'resolved',
      createdAt: BASE_CREATED,
      acknowledgedAt: '2026-12-15T12:05:00.000Z',
      resolvedAt: '2026-12-15T14:25:00.000Z', // 25m late
      slaTargets: {
        ackMinutes: 15,
        resolveMinutes: 120,
        ackDueAt: BASE_ACK_DUE,
        resolveDueAt: BASE_DUE,
      },
    };

    render(<SlaTimerBadge incident={incident} now={new Date('2026-12-15T15:00:00.000Z').getTime()} />);

    const badge = screen.getByTestId('sla-timer-badge');
    expect(badge).toHaveAttribute('data-sla-status', 'breached_resolved');
    expect(badge).toHaveTextContent('Resolved Late (+25m)');
    expect(badge.className).toContain('rose');
  });

  it('supports direct backend slaEvaluation status props across all five states', () => {
    const cases = [
      { status: 'on_track', remainingMs: 45 * 60_000, expected: 'On Track · 45m left' },
      { status: 'at_risk', remainingMs: 12 * 60_000, expected: 'At Risk · 12m left' },
      { status: 'breached', remainingMs: -20 * 60_000, expected: 'Breached +20m' },
      { status: 'met', remainingMs: 15 * 60_000, expected: 'SLA Met · 15m spare' },
      { status: 'breached_resolved', remainingMs: -18 * 60_000, expected: 'Resolved Late (+18m)' },
    ];

    cases.forEach(({ status, remainingMs, expected }) => {
      const { unmount } = render(
        <SlaTimerBadge slaEvaluation={{ status, remainingMs }} />
      );
      const badge = screen.getByTestId('sla-timer-badge');
      expect(badge).toHaveAttribute('data-sla-status', status);
      expect(badge).toHaveTextContent(expected);
      unmount();
    });
  });
});
