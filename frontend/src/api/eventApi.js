const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

function getAccessToken() {
  return window.localStorage.getItem('access_token')
}

async function request(path) {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  const token = getAccessToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`${API_BASE_URL}${path}`, { headers })
  const contentType = response.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await response.json() : null

  if (!response.ok) {
    const error = new Error(data?.detail || 'The request could not be completed.')
    error.status = response.status
    throw error
  }

  return data
}

export async function listUpcomingEvents() {
  return request('/api/events')
}

export async function searchEvents(filters = {}) {
  const params = new URLSearchParams()

  if (filters.name) params.set('name', filters.name)
  if (filters.venue) params.set('venue', filters.venue)
  if (filters.category) params.set('category', filters.category)
  if (filters.dateFrom) params.set('date_from', `${filters.dateFrom}T00:00:00Z`)
  if (filters.dateTo) params.set('date_to', `${filters.dateTo}T23:59:59Z`)
  if (filters.minPrice !== '' && filters.minPrice !== undefined && filters.minPrice !== null) {
    params.set('min_price', String(filters.minPrice))
  }
  if (filters.maxPrice !== '' && filters.maxPrice !== undefined && filters.maxPrice !== null) {
    params.set('max_price', String(filters.maxPrice))
  }

  const query = params.toString()
  return request(`/api/events/search${query ? `?${query}` : ''}`)
}
