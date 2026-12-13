const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {})
  headers.set('Content-Type', 'application/json')

  const token = window.localStorage.getItem('access_token')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })

  const contentType = response.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await response.json() : null

  if (!response.ok) {
    const error = new Error(data?.detail || 'The request could not be completed.')
    error.response = { data }
    error.status = response.status
    throw error
  }

  return data
}

export async function listEvents() {
  return request('/api/events', { method: 'GET' })
}

export async function createEvent(payload) {
  return request('/api/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateEvent(eventId, payload) {
  return request(`/api/events/${eventId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deleteEvent(eventId) {
  return request(`/api/events/${eventId}`, { method: 'DELETE' })
}

export async function addSeats(eventId, seats) {
  return request(`/api/events/${eventId}/add-seats`, {
    method: 'POST',
    body: JSON.stringify({ seats }),
  })
}
