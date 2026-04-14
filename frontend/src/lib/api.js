const BASE = '/api'

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || `HTTP ${res.status}`)
  }
  if (res.status === 204) return null
  return res.json()
}

// ─── Meetings ────────────────────────────────────────────────────────────────
export const meetingsApi = {
  list: (params = {}) => {
    const q = new URLSearchParams()
    if (params.search) q.set('search', params.search)
    if (params.date_from) q.set('date_from', params.date_from)
    if (params.date_to) q.set('date_to', params.date_to)
    if (params.skip != null) q.set('skip', params.skip)
    if (params.limit != null) q.set('limit', params.limit)
    return request(`/meetings?${q}`)
  },
  get: (id) => request(`/meetings/${id}`),
  create: (data) => request('/meetings', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/meetings/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => request(`/meetings/${id}`, { method: 'DELETE' }),
}

// ─── Action Items ─────────────────────────────────────────────────────────────
export const actionItemsApi = {
  listAll: (params = {}) => {
    const q = new URLSearchParams()
    if (params.status) q.set('status', params.status)
    if (params.assignee) q.set('assignee', params.assignee)
    return request(`/action-items?${q}`)
  },
  create: (meetingId, data) =>
    request(`/meetings/${meetingId}/action-items`, { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) =>
    request(`/action-items/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id) => request(`/action-items/${id}`, { method: 'DELETE' }),
}

// ─── Analytics ────────────────────────────────────────────────────────────────
export const analyticsApi = {
  get: () => request('/analytics'),
}

// ─── Digest ───────────────────────────────────────────────────────────────────
export const digestApi = {
  get: () => request('/digest'),
}
