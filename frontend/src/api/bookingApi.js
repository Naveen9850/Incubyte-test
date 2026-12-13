import { apiRequest } from './apiClient'

const BOOKING_ERROR_MESSAGE = 'The booking request could not be completed.'

export async function bookEvent(eventId, tickets) {
  return apiRequest(
    `/api/events/${eventId}/book`,
    {
      method: 'POST',
      body: JSON.stringify({ tickets }),
    },
    BOOKING_ERROR_MESSAGE
  )
}

export async function getMyBookings() {
  const bookings = await apiRequest('/api/bookings/me', { method: 'GET' })

  try {
    const events = await apiRequest('/api/events/search', { method: 'GET' })
    const eventById = new Map(events.map((event) => [event.id, event]))

    return bookings.map((booking) => ({
      ...booking,
      event: booking.event || eventById.get(booking.event_id) || null,
    }))
  } catch {
    return bookings
  }
}

export async function cancelBooking(bookingId) {
  return apiRequest(
    `/api/bookings/${bookingId}/cancel`,
    {
      method: 'POST',
    },
    'Unable to complete your booking request.'
  )
}
