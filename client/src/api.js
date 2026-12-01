const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

function getToken() {
  return localStorage.getItem('sweety_token');
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error((data && (data.error || data.errors?.[0]?.message)) || 'Request failed');
    err.status = res.status;
    err.errors = data?.errors;
    throw err;
  }
  return data;
}

export const api = {
  register: (email, password) => request('/api/auth/register', { method: 'POST', body: { email, password }, auth: false }),
  login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  getReadings: (date) => request(`/api/readings?date=${encodeURIComponent(date)}`),
  addReading: (reading) => request('/api/readings', { method: 'POST', body: reading }),
  updateReading: (id, reading) => request(`/api/readings/${encodeURIComponent(id)}`, { method: 'PUT', body: reading }),
  deleteReading: (id) => request(`/api/readings/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getReport: (type, date) => request(`/api/reports/${encodeURIComponent(type)}?date=${encodeURIComponent(date)}`),
};

export function saveSession({ user, token }) {
  localStorage.setItem('sweety_token', token);
  localStorage.setItem('sweety_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('sweety_token');
  localStorage.removeItem('sweety_user');
}

export function currentUser() {
  try {
    return JSON.parse(localStorage.getItem('sweety_user') || 'null');
  } catch {
    return null;
  }
}
