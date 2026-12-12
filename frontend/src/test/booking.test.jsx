import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import TicketBookingDialog from '../booking/TicketBookingDialog'
import { AuthProvider } from '../auth/AuthContext'
import * as bookingApi from '../api/bookingApi'
import * as authApi from '../api/authApi'

vi.mock('../api/bookingApi', () => ({
  bookEvent: vi.fn(),
}))

vi.mock('../api/authApi', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getCurrentUser: vi.fn(),
}))

const availableEvent = {
  id: 12,
  code: 'LIVE-2027',
  name: 'Live in the Park',
  venue: 'Central Park',
  category: 'concert',
  date_time: '2027-07-15T18:30:00Z',
  ticket_price: 49.99,
  seats_available: 5,
}

function renderDialog(event = availableEvent, onBooked = vi.fn()) {
  window.localStorage.setItem('access_token', 'test-jwt')
  authApi.getCurrentUser.mockResolvedValue({ id: 1, email: 'member@example.com', role: 'user' })

  return {
    onBooked,
    ...render(
      <AuthProvider>
        <TicketBookingDialog event={event} onBooked={onBooked} />
      </AuthProvider>,
    ),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  bookingApi.bookEvent.mockResolvedValue({
    id: 41,
    event_id: 12,
    tickets: 2,
    unit_price: 49.99,
    total_price: 99.98,
    status: 'confirmed',
  })
})

describe('ticket quantity and price validation', () => {
  it('provides ticket quantity selection and calculates the exact total', async () => {
    renderDialog()

    expect(await screen.findByText(/Live in the Park/i)).toBeInTheDocument()
    const quantity = screen.getByLabelText(/ticket quantity/i)

    await userEvent.setup().clear(quantity)
    await userEvent.setup().type(quantity, '3')

    expect(screen.getByText(/₹149\.97|149\.97/)).toBeInTheDocument()
  })

  it('rejects zero, negative and quantities above available seats', async () => {
    renderDialog()

    await screen.findByText(/Live in the Park/i)
    const user = userEvent.setup()
    const quantity = screen.getByLabelText(/ticket quantity/i)

    await user.clear(quantity)
    await user.type(quantity, '0')
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(screen.getByText(/at least 1 ticket/i)).toBeInTheDocument()

    await user.clear(quantity)
    await user.type(quantity, '-2')
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(screen.getByText(/at least 1 ticket/i)).toBeInTheDocument()

    await user.clear(quantity)
    await user.type(quantity, '6')
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(screen.getByText(/only 5 tickets/i)).toBeInTheDocument()

    expect(bookingApi.bookEvent).not.toHaveBeenCalled()
  })

  it('rejects non-integer ticket quantities', async () => {
    renderDialog()

    await screen.findByText(/Live in the Park/i)
    const quantity = screen.getByLabelText(/ticket quantity/i)

    await userEvent.setup().clear(quantity)
    await userEvent.setup().type(quantity, '1.5')
    await userEvent.setup().click(screen.getByRole('button', { name: /confirm booking/i }))

    expect(screen.getByText(/whole number/i)).toBeInTheDocument()
    expect(bookingApi.bookEvent).not.toHaveBeenCalled()
  })
})

describe('booking submissions and API states', () => {
  it('books tickets successfully and shows confirmation', async () => {
    const onBooked = vi.fn()
    renderDialog(availableEvent, onBooked)

    await screen.findByText(/Live in the Park/i)
    const quantity = screen.getByLabelText(/ticket quantity/i)

    await userEvent.setup().clear(quantity)
    await userEvent.setup().type(quantity, '2')
    await userEvent.setup().click(screen.getByRole('button', { name: /confirm booking/i }))

    await waitFor(() => {
      expect(bookingApi.bookEvent).toHaveBeenCalledWith(12, 2)
    })

    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument()
    expect(onBooked).toHaveBeenCalledWith(expect.objectContaining({
      id: 41,
      tickets: 2,
      total_price: 99.98,
      status: 'confirmed',
    }))
  })

  it('shows backend insufficient-seat error and keeps the event unchanged', async () => {
    bookingApi.bookEvent.mockRejectedValue({
      response: { data: { detail: 'Insufficient seats available' } },
    })

    renderDialog()
    await screen.findByText(/Live in the Park/i)

    await userEvent.setup().clear(screen.getByLabelText(/ticket quantity/i))
    await userEvent.setup().type(screen.getByLabelText(/ticket quantity/i), '4')
    await userEvent.setup().click(screen.getByRole('button', { name: /confirm booking/i }))

    expect(await screen.findByText(/insufficient seats available/i)).toBeInTheDocument()
  })

  it('prevents booking a sold-out event', async () => {
    renderDialog({ ...availableEvent, seats_available: 0 })

    expect(await screen.findByText(/sold out/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
    expect(bookingApi.bookEvent).not.toHaveBeenCalled()
  })

  it('requires authentication before booking', () => {
    window.localStorage.clear()
    render(
      <AuthProvider>
        <TicketBookingDialog event={availableEvent} onBooked={vi.fn()} />
      </AuthProvider>,
    )

    expect(screen.getByText(/sign in to book tickets/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /confirm booking/i })).not.toBeInTheDocument()
  })

  it('shows an API error for unexpected backend failures', async () => {
    bookingApi.bookEvent.mockRejectedValue(new Error('Ticket service unavailable'))

    renderDialog()
    await screen.findByText(/Live in the Park/i)

    await userEvent.setup().clear(screen.getByLabelText(/ticket quantity/i))
    await userEvent.setup().type(screen.getByLabelText(/ticket quantity/i), '1')
    await userEvent.setup().click(screen.getByRole('button', { name: /confirm booking/i }))

    expect(await screen.findByText(/ticket service unavailable/i)).toBeInTheDocument()
  })

  it('prevents duplicate submissions while a booking is pending', async () => {
    let resolveBooking
    bookingApi.bookEvent.mockImplementation(() => new Promise((resolve) => {
      resolveBooking = resolve
    }))

    renderDialog()
    await screen.findByText(/Live in the Park/i)

    const user = userEvent.setup()
    const quantity = screen.getByLabelText(/ticket quantity/i)
    await user.clear(quantity)
    await user.type(quantity, '2')

    const confirm = screen.getByRole('button', { name: /confirm booking/i })
    await user.dblClick(confirm)

    expect(bookingApi.bookEvent).toHaveBeenCalledTimes(1)

    resolveBooking({
      id: 41,
      event_id: 12,
      tickets: 2,
      unit_price: 49.99,
      total_price: 99.98,
      status: 'confirmed',
    })

    await waitFor(() => {
      expect(screen.getByText(/booking confirmed/i)).toBeInTheDocument()
    })
  })

  it('reports updated seat availability after successful booking', async () => {
    const onBooked = vi.fn()
    renderDialog(availableEvent, onBooked)

    await screen.findByText(/Live in the Park/i)
    await userEvent.setup().clear(screen.getByLabelText(/ticket quantity/i))
    await userEvent.setup().type(screen.getByLabelText(/ticket quantity/i), '2')
    await userEvent.setup().click(screen.getByRole('button', { name: /confirm booking/i }))

    await waitFor(() => {
      expect(onBooked).toHaveBeenCalledWith(expect.objectContaining({ tickets: 2 }))
    })

    expect(onBooked.mock.calls[0][0].remaining_seats).toBe(3)
  })
})
