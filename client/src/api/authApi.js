import { api } from './client';

export async function register({ name, email, password, role }) {
  return api.post('/auth/register', { name, email, password, role });
}

export async function login({ email, password }) {
  return api.post('/auth/login', { email, password });
}

export async function demoLogin() {
  return api.post('/auth/demo', {});
}

export async function getMe() {
  const data = await api.get('/auth/me');
  return data?.user ?? data;
}

export async function listUsers() {
  return api.get('/auth/users');
}
