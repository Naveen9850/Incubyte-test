import { apiRequest } from './apiClient'

export async function listUpcomingEvents() {
  return apiRequest('/api/events')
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
  return apiRequest(`/api/events/search${query ? `?${query}` : ''}`)
}
