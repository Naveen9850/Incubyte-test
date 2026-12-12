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
    const error = new Error(data?.detail || 'The booking request could not be completed.')
    error.response = { data }
    error.status = response.status
    throw error
  }

  return data
}

export async function bookEvent(eventId, tickets) {
  return request(`/api/events/${eventId}/book`, {
    method: 'POST',
    body: JSON.stringify({ tickets }),
  })
}
