import { useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import { bookEvent } from '../api/bookingApi'
import { apiDate } from '../events/eventTime'

function toPaise(value) {
  const [rupees, paise = ''] = String(value).split('.')
  return Number(rupees) * 100 + Number((paise + '00').slice(0, 2))
}

function formatRupeesFromPaise(paise) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(paise / 100)
}

function getErrorMessage(error) {
  return error?.response?.data?.detail || error?.message || 'Unable to complete your booking.'
}

export default function TicketBookingDialog({ event, onBooked }) {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const [tickets, setTickets] = useState('1')
  const [validationError, setValidationError] = useState('')
  const [apiError, setApiError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [confirmation, setConfirmation] = useState(null)

  if (authLoading) {
    return <div role="status" className="p-4 text-center font-bold text-slate-600">Loading authentication…</div>
  }

  if (!isAuthenticated) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-center">
        <p className="font-bold text-slate-950">Sign in to book tickets</p>
      </section>
    )
  }

  const parsedTickets = Number(tickets)
  const ticketCountValid = Number.isInteger(parsedTickets) && parsedTickets >= 1
  const withinSeatLimit = ticketCountValid && parsedTickets <= event.seats_available
  const totalPaise = withinSeatLimit ? toPaise(event.ticket_price) * parsedTickets : 0

  const validate = () => {
    if (String(tickets).trim() === '' || !ticketCountValid) {
      setValidationError('Tickets must be a whole number with at least 1 ticket.')
      return false
    }
    if (!withinSeatLimit) {
      setValidationError(`Only ${event.seats_available} tickets are available.`)
      return false
    }
    setValidationError('')
    return true
  }

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault()
    if (isSubmitting) return
    if (!(apiDate(event.date_time) > Date.now())) {
      setValidationError('Event started')
      return
    }
    setApiError('')
    setConfirmation(null)

    if (!validate()) return

    setIsSubmitting(true)
    try {
      const booking = await bookEvent(event.id, parsedTickets)
      const remainingSeats = event.seats_available - booking.tickets
      const bookingWithSeats = { ...booking, remaining_seats: remainingSeats }
      setConfirmation(bookingWithSeats)
      onBooked?.(bookingWithSeats)
    } catch (error) {
      setApiError(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (event.seats_available <= 0) {
    return (
      <section className="rounded-2xl border border-red-200 bg-red-50 p-5">
        <p className="font-black text-red-700">Sold out</p>
        <button type="button" disabled className="mt-4 w-full rounded-xl bg-slate-300 px-4 py-3 font-bold text-slate-600">
          Confirm booking
        </button>
      </section>
    )
  }

  if (confirmation) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5" role="status">
        <p className="font-black text-emerald-700">Booking confirmed</p>
        <p className="mt-2 text-sm text-slate-700">{confirmation.tickets} ticket(s) booked for {formatRupeesFromPaise(totalPaise)}.</p>
      </section>
    )
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="font-black text-slate-950">{event.name}</p>
      <p className="mt-1 text-sm text-slate-500">{event.seats_available} tickets available</p>

      {validationError && <p role="alert" className="mt-4 text-sm font-bold text-red-600">{validationError}</p>}
      {apiError && <p role="alert" className="mt-4 text-sm font-bold text-red-600">{apiError}</p>}

      <form onSubmit={handleSubmit} className="mt-5" noValidate>
        <label htmlFor="ticket-quantity" className="text-sm font-bold text-slate-700">
          Ticket quantity
          <input
            id="ticket-quantity"
            type="number"
            min="1"
            max={event.seats_available}
            step="1"
            value={tickets}
            onChange={(changeEvent) => {
              setTickets(changeEvent.target.value)
              setValidationError('')
              setApiError('')
            }}
            className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-amber-500"
          />
        </label>

        <div className="mt-5 flex items-end justify-between border-t border-slate-100 pt-4">
          <p className="text-sm font-bold text-slate-500">Total</p>
          <p className="text-xl font-black text-slate-950">{formatRupeesFromPaise(totalPaise)}</p>
        </div>

        <button
          type="submit"
          disabled={isSubmitting || event.seats_available <= 0}
          className="mt-5 w-full rounded-xl bg-slate-950 px-4 py-3.5 font-bold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Booking…' : 'Confirm booking'}
        </button>
      </form>
    </section>
  )
}
