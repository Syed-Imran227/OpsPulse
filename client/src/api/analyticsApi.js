import { api } from './client';

export async function getAnalyticsSummary(options = {}) {
  return api.get('/analytics/summary', options);
}
