// Thin API client for the FastAPI backend. All calls use relative /api URLs
// so they work through the Vite dev proxy and through nginx in the container.
// The session token is kept in localStorage and sent as a Bearer header.

const BASE = '/api'
const TOKEN_KEY = 'lss-token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function request(path, options = {}) {
  const token = tokenStore.get()
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const body = await res.json()
      if (body?.detail) detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch {
      /* keep the status text */
    }
    if (res.status === 401 && !path.startsWith('/auth/login')) tokenStore.clear()
    throw new ApiError(detail, res.status)
  }
  if (res.status === 204) return null
  return res.json()
}

const put = (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) })
const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) })
const patch = (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) })
const del = (path) => request(path, { method: 'DELETE' })

export const api = {
  health: () => request('/health'),
  login: (email, password) => post('/auth/login', { email, password }),
  logout: () => post('/auth/logout', {}),
  me: () => request('/auth/me'),
  changePassword: (currentPassword, newPassword) => post('/auth/password', { currentPassword, newPassword }),
  getState: () => request('/state'),
  saveMasterData: ({ families, products, matrix, lines }) => put('/master-data', { families, products, matrix, lines }),
  saveSchedule: (lineId, dateKey, items) => put(`/schedules/${lineId}/${dateKey}`, { dateKey, items }),
  reportProduction: (lineId, jobId, produced) => patch(`/schedules/${lineId}/jobs/${jobId}/production`, { produced }),
  addFailure: (failure) => post('/failures', failure),
  removeFailure: (id) => del(`/failures/${id}`),
  createUser: (account) => post('/users', account),
  updateUser: (id, patchBody) => put(`/users/${id}`, patchBody),
  resetUserPassword: (id) => post(`/users/${id}/reset-password`, {}),
  removeUser: (id) => del(`/users/${id}`),
  reset: () => post('/reset', {}),
}
