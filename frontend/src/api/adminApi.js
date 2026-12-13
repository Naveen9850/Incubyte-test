import { apiRequest } from './apiClient'

export async function listEvents() {
  return apiRequest('/api/events', { method: 'GET' })
}

export async function createEvent(payload) {
  return apiRequest('/api/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateEvent(eventId, payload) {
  return apiRequest(`/api/events/${eventId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deleteEvent(eventId) {
  return apiRequest(`/api/events/${eventId}`, { method: 'DELETE' })
}

export async function addSeats(eventId, seats) {
  return apiRequest(`/api/events/${eventId}/add-seats`, {
    method: 'POST',
    body: JSON.stringify({ seats }),
  })
}
