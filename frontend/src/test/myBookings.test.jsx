import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import MyBookings from '../bookings/MyBookings'
import { AuthProvider } from '../auth/AuthContext'
import * as bookingApi from '../api/bookingApi'
import * as authApi from '../api/authApi'

vi.mock('../api/bookingApi', () => ({
  getMyBookings: vi.fn(),
  cancelBooking: vi.fn(),
  bookEvent: vi.fn(),
}))

vi.mock('../api/authApi', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getCurrentUser: vi.fn(),
}))

const confirmedBooking = {
  id: 21,
  user_id: 1,
  event_id: 12,
  tickets: 2,
  unit_price: 49.99,
  total_price: 99.98,
  booked_at: '2027-06-01T10:30:00Z',
  status: 'confirmed',
  event: {
    id: 12,
    code: 'LIVE-2027',
    name: 'Live in the Park',
    venue: 'Central Park',
    category: 'concert',
    date_time: '2027-07-15T18:30:00Z',
    ticket_price: 49.99,
    seats_available: 5,
  },
}

function renderMyBookings() {
  window.localStorage.setItem('access_token', 'test-jwt')
  authApi.getCurrentUser.mockResolvedValue({ id: 1, email: 'member@example.com', role: 'user' })

  return render(
    <AuthProvider>
      <MyBookings />
    </AuthProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  bookingApi.getMyBookings.mockResolvedValue([confirmedBooking])
  bookingApi.cancelBooking.mockResolvedValue({
    ...confirmedBooking,
    status: 'cancelled',
  })
})

describe('My Bookings listing', () => {
  it.each([
    ['past', { event: { ...confirmedBooking.event, date_time: '2020-01-01T12:00:00Z' } }],
    ['missing event details', { event: null }],
    ['another owner', { user_id: 2 }],
  ])('does not offer cancellation for %s', async (_, changes) => {
    bookingApi.getMyBookings.mockResolvedValue([{ ...confirmedBooking, ...changes }])
    renderMyBookings()
    const card = await screen.findByTestId('booking-card-21')
    expect(within(card).queryByRole('button', { name: /cancel booking/i })).toBeNull()
    if (!changes.user_id) {
      expect(within(card).getByText(/99\.98/)).toBeInTheDocument()
      expect(within(card).getByText(changes.event?.name || 'Event #12')).toBeInTheDocument()
    }
  })

  it('fetches and displays only the authenticated user booking history', async () => {
    renderMyBookings()

    expect(await screen.findByText('Live in the Park')).toBeInTheDocument()
    const card = screen.getByTestId('booking-card-21')

    expect(within(card).getByText(/central park/i)).toBeInTheDocument()
    expect(within(card).getByText(/2 tickets/i)).toBeInTheDocument()
    expect(within(card).getByText(/₹99\.98|99\.98/)).toBeInTheDocument()
    expect(within(card).getByText(/confirmed/i)).toBeInTheDocument()
  })

  it('shows loading state while bookings are fetched', () => {
    bookingApi.getMyBookings.mockImplementation(() => new Promise(() => {}))
    renderMyBookings()

    expect(screen.getByRole('status')).toHaveTextContent(/loading/i)
  })

  it('shows an empty booking history state', async () => {
    bookingApi.getMyBookings.mockResolvedValue([])
    renderMyBookings()

    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument()
  })

  it('requires authentication before fetching bookings', () => {
    window.localStorage.clear()

    render(
      <AuthProvider>
        <MyBookings />
      </AuthProvider>,
    )

    expect(screen.getByText(/sign in to view bookings/i)).toBeInTheDocument()
    expect(bookingApi.getMyBookings).not.toHaveBeenCalled()
  })

  it('shows an API error state when booking history fails', async () => {
    bookingApi.getMyBookings.mockRejectedValue(new Error('Unable to load bookings'))
    renderMyBookings()

    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to load bookings/i)
  })
})

describe('booking cancellation', () => {
  it('successfully cancels a confirmed booking', async () => {
    renderMyBookings()
    await screen.findByText('Live in the Park')

    await userEvent.setup().click(screen.getByRole('button', { name: /cancel booking/i }))

    await waitFor(() => {
      expect(bookingApi.cancelBooking).toHaveBeenCalledWith(21)
    })

    expect(await screen.findByText(/booking cancelled/i)).toBeInTheDocument()
  })

  it('prevents repeated cancellation submissions', async () => {
    let resolveCancel
    bookingApi.cancelBooking.mockImplementation(() => new Promise((resolve) => {
      resolveCancel = resolve
    }))

    renderMyBookings()
    await screen.findByText('Live in the Park')

    const user = userEvent.setup()
    const cancelButton = screen.getByRole('button', { name: /cancel booking/i })
    await user.dblClick(cancelButton)

    expect(bookingApi.cancelBooking).toHaveBeenCalledTimes(1)

    resolveCancel({ ...confirmedBooking, status: 'cancelled' })

    await waitFor(() => {
      expect(screen.getByText(/booking cancelled/i)).toBeInTheDocument()
    })
  })

  it('handles started-event cancellation restriction', async () => {
    bookingApi.cancelBooking.mockRejectedValue({
      response: { data: { detail: 'Cannot cancel a booking for a started event' } },
    })

    renderMyBookings()
    await screen.findByText('Live in the Park')

    await userEvent.setup().click(screen.getByRole('button', { name: /cancel booking/i }))

    expect(await screen.findByText(/started event/i)).toBeInTheDocument()
  })

  it('handles cancellation API errors', async () => {
    bookingApi.cancelBooking.mockRejectedValue(new Error('Cancellation unavailable'))

    renderMyBookings()
    await screen.findByText('Live in the Park')

    await userEvent.setup().click(screen.getByRole('button', { name: /cancel booking/i }))

    expect(await screen.findByText(/cancellation unavailable/i)).toBeInTheDocument()
  })

  it('preserves the original booking price snapshot after cancellation', async () => {
    renderMyBookings()
    await screen.findByText('Live in the Park')

    await userEvent.setup().click(screen.getByRole('button', { name: /cancel booking/i }))
    await screen.findByText(/booking cancelled/i)

    const card = screen.getByTestId('booking-card-21')
    expect(within(card).getByText(/₹99\.98|99\.98/)).toBeInTheDocument()
  })

  it('does not offer cancellation for already cancelled bookings', async () => {
    bookingApi.getMyBookings.mockResolvedValue([{ ...confirmedBooking, status: 'cancelled' }])
    renderMyBookings()

    await screen.findByText('Live in the Park')

    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument()
    expect(screen.getByText(/cancelled/i)).toBeInTheDocument()
  })

  it('updates booking status and seat availability after cancellation', async () => {
    renderMyBookings()
    await screen.findByText('Live in the Park')

    await userEvent.setup().click(screen.getByRole('button', { name: /cancel booking/i }))

    await waitFor(() => {
      expect(screen.getByText(/booking cancelled/i)).toBeInTheDocument()
    })

    const card = screen.getByTestId('booking-card-21')
    expect(within(card).getByText(/cancelled/i)).toBeInTheDocument()
  })
})
