import { Incident } from '../models/Incident.js';
import { evaluateSla } from '../services/slaService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getAnalyticsSummary = asyncHandler(async (_req, res) => {
  const incidents = await Incident.find({}).lean();
  const now = new Date();

  const totals = {
    all: incidents.length,
    active: 0,
    resolved: 0,
    breachedActive: 0,
    atRiskActive: 0,
  };

  const bySeverity = {
    'SEV-1': 0,
    'SEV-2': 0,
    'SEV-3': 0,
    'SEV-4': 0,
  };

  const byStatus = {
    open: 0,
    investigating: 0,
    mitigated: 0,
    resolved: 0,
  };

  const serviceStats = new Map();
  let resolvedMetCount = 0;
  let mttrMinutesSum = 0;

  for (const incident of incidents) {
    const sla = evaluateSla(incident, now);

    if (bySeverity[incident.severity] !== undefined) {
      bySeverity[incident.severity] += 1;
    }
    if (byStatus[incident.status] !== undefined) {
      byStatus[incident.status] += 1;
    }

    const svcEntry = serviceStats.get(incident.service) || {
      service: incident.service,
      total: 0,
      active: 0,
      breached: 0,
    };
    svcEntry.total += 1;

    if (incident.status === 'resolved') {
      totals.resolved += 1;
      if (sla.slaStatus === 'met') {
        resolvedMetCount += 1;
      } else {
        svcEntry.breached += 1;
      }
      mttrMinutesSum += sla.mttrMinutes ?? 0;
    } else {
      totals.active += 1;
      svcEntry.active += 1;
      if (sla.slaStatus === 'breached') {
        totals.breachedActive += 1;
        svcEntry.breached += 1;
      } else if (sla.slaStatus === 'at_risk') {
        totals.atRiskActive += 1;
      }
    }

    serviceStats.set(incident.service, svcEntry);
  }

  const slaComplianceRate =
    totals.resolved > 0
      ? Number(((resolvedMetCount / totals.resolved) * 100).toFixed(1))
      : 100;

  const avgMttrMinutes =
    totals.resolved > 0 ? Math.round(mttrMinutesSum / totals.resolved) : 0;

  const topServices = Array.from(serviceStats.values())
    .sort((a, b) => b.total - a.total || b.active - a.active || a.service.localeCompare(b.service))
    .slice(0, 5);

  res.status(200).json({
    totals,
    slaComplianceRate,
    avgMttrMinutes,
    bySeverity,
    byStatus,
    topServices,
  });
});
