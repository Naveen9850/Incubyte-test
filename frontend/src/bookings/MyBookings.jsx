import { useEffect, useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import { cancelBooking, getMyBookings } from '../api/bookingApi'
import { apiDate } from '../events/eventTime'
import { useUpcoming } from '../events/useUpcoming'

function CancelButton({ booking, cancellingId, onCancel }) {
  const start = booking.event?.date_time
  const upcoming = useUpcoming(start)
  if (!upcoming || booking.status !== 'confirmed') return null

  return (
    <button
      type="button"
      onClick={() => apiDate(start) > Date.now() && onCancel(booking.id)}
      disabled={cancellingId !== null}
      className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {cancellingId === booking.id ? 'Cancelling…' : 'Cancel booking'}
    </button>
  )
}

function formatDate(value) {
  if (!value) return 'Date unavailable'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(apiDate(value))
}

function formatPrice(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(value)
}

function getErrorMessage(error) {
  return error?.response?.data?.detail || error?.message || 'Unable to complete your request.'
}

export default function MyBookings() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const [bookings, setBookings] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [cancellingId, setCancellingId] = useState(null)
  const [cancellationError, setCancellationError] = useState('')
  const [confirmationId, setConfirmationId] = useState(null)

  useEffect(() => {
    if (authLoading || !isAuthenticated) return undefined

    let active = true
    setIsLoading(true)
    setError('')

    getMyBookings()
      .then((items) => {
        if (active) setBookings(items)
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [authLoading, isAuthenticated])

  if (authLoading) {
    return <div role="status" className="p-10 text-center font-bold text-slate-600">Loading your session…</div>
  }

  if (!isAuthenticated) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-24 text-center">
        <h1 className="text-3xl font-black text-slate-950">Sign in to view bookings</h1>
      </main>
    )
  }

  const handleCancel = async (bookingId) => {
    if (cancellingId !== null) return

    setCancellingId(bookingId)
    setCancellationError('')
    setConfirmationId(null)

    try {
      const cancelled = await cancelBooking(bookingId)
      setBookings((current) => current.map((booking) =>
        booking.id === bookingId
          ? {
              ...booking,
              ...cancelled,
              status: 'cancelled',
              event: booking.event
                ? {
                    ...booking.event,
                    seats_available: (booking.event.seats_available || 0) + booking.tickets,
                  }
                : booking.event,
            }
          : booking
      ))
      setConfirmationId(bookingId)
    } catch (requestError) {
      setCancellationError(getErrorMessage(requestError))
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <section className="border-b border-slate-200 bg-slate-950 px-4 py-14 text-white">
        <div className="mx-auto max-w-5xl">
          <p className="text-sm font-bold uppercase tracking-[0.24em] text-amber-400">Your tickets</p>
          <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl">My bookings</h1>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-8">
        {isLoading && <div role="status" className="rounded-2xl border border-slate-200 bg-white p-10 text-center font-bold text-slate-600">Loading bookings…</div>}
        {error && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center font-bold text-red-700">{error}</div>}
        {cancellationError && <div role="alert" className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-5 text-center font-bold text-red-700">{cancellationError}</div>}

        {!isLoading && !error && bookings.length === 0 && (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <h2 className="text-xl font-black text-slate-950">No bookings yet</h2>
            <p className="mt-2 text-slate-600">Your confirmed event tickets will appear here.</p>
          </div>
        )}

        {confirmationId !== null && (
          <p role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">
            Booking cancelled
          </p>
        )}

        {!isLoading && !error && bookings.map((booking) => {
          const event = booking.event
          const cancelled = booking.status === 'cancelled'
          const eventName = event?.name || `Event #${booking.event_id}`
          const eventVenue = event?.venue

          return (
            <article
              key={booking.id}
              data-testid={`booking-card-${booking.id}`}
              className="mb-5 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="p-6 sm:p-7">
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Booking #{booking.id}</p>
                    <h2 className="mt-2 text-2xl font-black text-slate-950">{eventName}</h2>
                    {eventVenue && <p className="mt-2 font-semibold text-slate-700">{eventVenue}</p>}
                  </div>

                  <span className={`h-fit rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide ${cancelled ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-700'}`}>
                    {cancelled ? 'Cancelled' : 'Confirmed'}
                  </span>
                </div>

                <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Tickets</p>
                    <p className="mt-1 font-black text-slate-950">{booking.tickets} tickets</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Booked</p>
                    <p className="mt-1 font-semibold text-slate-700">{formatDate(booking.booked_at)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Total</p>
                    <p className="mt-1 font-black text-slate-950">{formatPrice(booking.total_price)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Seats</p>
                    <p className="mt-1 font-black text-slate-950">
                      {event?.seats_available !== undefined ? `${event.seats_available} available` : 'Unavailable'}
                    </p>
                  </div>
                </div>

                {booking.user_id === user.id && (
                  <CancelButton booking={booking} cancellingId={cancellingId} onCancel={handleCancel} />
                )}
              </div>
            </article>
          )
        })}
      </section>
    </main>
  )
}
