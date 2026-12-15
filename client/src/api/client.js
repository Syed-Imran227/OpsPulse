export const TOKEN_STORAGE_KEY = 'opspulse_token';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

let unauthorizedListener = null;

export function setUnauthorizedListener(listener) {
  unauthorizedListener = listener;
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function clearStoredToken() {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export class ApiError extends Error {
  constructor({ status = 500, code = 'API_ERROR', message = 'Request failed', details = null }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseResponseBody(response) {
  const contentType = response.headers?.get?.('content-type') || '';
  if (response.status === 204) return null;

  if (contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  try {
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return { message: text };
    }
  } catch {
    return null;
  }
}

function normalizeErrorPayload(status, payload) {
  if (payload && typeof payload === 'object' && payload.error && typeof payload.error === 'object') {
    return {
      status,
      code: payload.error.code || `HTTP_${status}`,
      message: payload.error.message || 'An unexpected server error occurred',
      details: payload.error.details ?? null,
    };
  }

  if (payload && typeof payload === 'object' && typeof payload.message === 'string') {
    return {
      status,
      code: payload.code || `HTTP_${status}`,
      message: payload.message,
      details: payload.details ?? null,
    };
  }

  return {
    status,
    code: `HTTP_${status}`,
    message: status >= 500 ? 'Server error. Please verify the API is running.' : 'Request could not be completed.',
    details: null,
  };
}

export async function apiRequest(path, options = {}) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE}${normalizedPath}`;
  const { method = 'GET', body, headers = {}, token: explicitToken, signal } = options;

  const token = explicitToken !== undefined ? explicitToken : getStoredToken();
  const requestHeaders = { ...headers };

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let serializedBody = body;
  if (body !== undefined && body !== null && !(body instanceof FormData)) {
    if (!requestHeaders['Content-Type']) {
      requestHeaders['Content-Type'] = 'application/json';
    }
    if (typeof body !== 'string') {
      serializedBody = JSON.stringify(body);
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: serializedBody,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach OpsPulse API server. Check that the backend is running.',
      details: err?.message || null,
    });
  }

  const data = await parseResponseBody(response);

  if (!response.ok) {
    const normalized = normalizeErrorPayload(response.status, data);
    if (
      response.status === 401 &&
      token &&
      !normalizedPath.startsWith('/auth/login') &&
      !normalizedPath.startsWith('/auth/register') &&
      !normalizedPath.startsWith('/auth/demo') &&
      typeof unauthorizedListener === 'function'
    ) {
      unauthorizedListener();
    }
    throw new ApiError(normalized);
  }

  return data;
}

export function buildQueryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  get: (path, options = {}) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) => apiRequest(path, { ...options, method: 'POST', body }),
  patch: (path, body, options = {}) => apiRequest(path, { ...options, method: 'PATCH', body }),
  put: (path, body, options = {}) => apiRequest(path, { ...options, method: 'PUT', body }),
  delete: (path, options = {}) => apiRequest(path, { ...options, method: 'DELETE' }),
};
