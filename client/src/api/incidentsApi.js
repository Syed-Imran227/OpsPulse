import { api, buildQueryString } from './client';

export async function listIncidents(params = {}, options = {}) {
  const qs = buildQueryString(params);
  return api.get(`/incidents${qs}`, options);
}

export async function getIncident(id, options = {}) {
  return api.get(`/incidents/${id}`, options);
}

export async function createIncident(payload, options = {}) {
  return api.post('/incidents', payload, options);
}

export async function updateIncident(id, payload, options = {}) {
  return api.patch(`/incidents/${id}`, payload, options);
}

export async function addIncidentNote(id, payload, options = {}) {
  return api.post(`/incidents/${id}/notes`, payload, options);
}

export async function deleteIncident(id, options = {}) {
  return api.delete(`/incidents/${id}`, options);
}
