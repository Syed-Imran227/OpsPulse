import { api, buildQueryString } from './client';

export async function listRunbooks(params = {}, options = {}) {
  const qs = buildQueryString(params);
  return api.get(`/runbooks${qs}`, options);
}

export async function getRunbook(id, options = {}) {
  return api.get(`/runbooks/${id}`, options);
}

export async function createRunbook(payload, options = {}) {
  return api.post('/runbooks', payload, options);
}

export async function updateRunbook(id, payload, options = {}) {
  return api.patch(`/runbooks/${id}`, payload, options);
}

export async function deleteRunbook(id, options = {}) {
  return api.delete(`/runbooks/${id}`, options);
}
