import { useEffect, useMemo, useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import { listUpcomingEvents, searchEvents } from '../api/eventApi'
import TicketBookingDialog from '../booking/TicketBookingDialog'
import { apiDate } from './eventTime'
import { useUpcoming } from './useUpcoming'

const EMPTY_FILTERS = {
  name: '',
  venue: '',
  category: '',
  dateFrom: '',
  dateTo: '',
  minPrice: '',
  maxPrice: '',
}

function formatDate(value) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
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

function EventCard({ event, onBooked }) {
  const soldOut = event.seats_available <= 0
  const upcoming = useUpcoming(event.date_time)
  const [bookingOpen, setBookingOpen] = useState(false)

  return (
    <article
      data-testid={`event-card-${event.id}`}
      className="group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
    >
      <div className="h-44 bg-[linear-gradient(135deg,#0f172a,#334155)] p-6 text-white">
        <div className="flex h-full flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] backdrop-blur">
              {event.category}
            </span>
            {soldOut && <span className="rounded-full bg-red-500 px-3 py-1 text-xs font-black uppercase tracking-wide">Sold out</span>}
          </div>
          <h2 className="text-2xl font-black leading-tight">{event.name}</h2>
        </div>
      </div>

      <div className="p-6">
        <p className="font-semibold text-slate-700">{event.venue}</p>
        <p className="mt-2 text-sm text-slate-500">{formatDate(event.date_time)}</p>

        <div className="mt-6 flex items-end justify-between gap-4 border-t border-slate-100 pt-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">From</p>
            <p className="mt-1 text-xl font-black text-slate-950">{formatPrice(event.ticket_price)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Availability</p>
            <p className={`mt-1 font-black ${soldOut ? 'text-red-600' : 'text-emerald-600'}`}>
              {soldOut ? '0 seats' : `${event.seats_available} seats`}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={soldOut || !upcoming}
          onClick={() => setBookingOpen(true)}
          className="mt-5 w-full rounded-xl bg-slate-950 px-4 py-3 font-bold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {!upcoming ? 'Event started' : soldOut ? 'Unavailable' : 'Book tickets'}
        </button>

        {bookingOpen && upcoming && (
          <div className="mt-5">
            <TicketBookingDialog
              event={event}
              onBooked={(booking) => {
                onBooked?.(booking)
                setBookingOpen(false)
              }}
            />
          </div>
        )}
      </div>
    </article>
  )
}

export default function EventCatalog() {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const [events, setEvents] = useState([])
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [hasSearched, setHasSearched] = useState(false)

  const hasFilters = useMemo(
    () => Object.values(filters).some((value) => value !== ''),
    [filters],
  )

  useEffect(() => {
    if (authLoading || !isAuthenticated) return undefined

    let active = true
    setIsLoading(true)
    setError('')

    listUpcomingEvents()
      .then((items) => {
        if (active) setEvents(items)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load events')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [authLoading, isAuthenticated])

  useEffect(() => {
    if (authLoading || !isAuthenticated || !hasFilters) return undefined

    let active = true
    setIsLoading(true)
    setError('')
    setHasSearched(true)

    const normalizedFilters = {
      ...filters,
      minPrice: filters.minPrice === '' ? '' : Number(filters.minPrice),
      maxPrice: filters.maxPrice === '' ? '' : Number(filters.maxPrice),
    }

    const timer = window.setTimeout(() => {
      searchEvents(normalizedFilters)
        .then((items) => {
          if (active) setEvents(items)
        })
        .catch((requestError) => {
          if (active) setError(requestError.message || 'Search unavailable')
        })
        .finally(() => {
          if (active) setIsLoading(false)
        })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [filters, authLoading, isAuthenticated, hasFilters])

  const updateFilter = (field, value) => {
    setFilters((current) => ({ ...current, [field]: value }))
  }

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS)
    setHasSearched(false)
    setError('')

    if (isAuthenticated) {
      setIsLoading(true)
      listUpcomingEvents()
        .then(setEvents)
        .catch((requestError) => setError(requestError.message || 'Unable to load events'))
        .finally(() => setIsLoading(false))
    }
  }

  const handleBooked = (booking) => {
    setEvents((current) => current.map((event) =>
      event.id === booking.event_id
        ? { ...event, seats_available: booking.remaining_seats }
        : event
    ))
  }

  if (authLoading) {
    return <div role="status" className="p-10 text-center font-bold text-slate-600">Loading your session…</div>
  }

  if (!isAuthenticated) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-24 text-center">
        <h1 className="text-3xl font-black text-slate-950">Sign in to view events</h1>
        <p className="mt-3 text-slate-600">Your upcoming event collection is available after authentication.</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <section className="border-b border-slate-200 bg-slate-950 px-4 py-14 text-white">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm font-bold uppercase tracking-[0.24em] text-amber-400">Discover live experiences</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-black tracking-tight sm:text-5xl">Find your next unforgettable event</h1>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8">
        <div className="mb-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-bold text-slate-700">
              Search by name
              <input
                type="search"
                value={filters.name}
                onChange={(event) => updateFilter('name', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
                placeholder="Event name"
              />
            </label>

            <label className="text-sm font-bold text-slate-700">
              Venue
              <input
                type="search"
                value={filters.venue}
                onChange={(event) => updateFilter('venue', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
                placeholder="Venue"
              />
            </label>

            <label className="text-sm font-bold text-slate-700">
              Category
              <select
                value={filters.category}
                onChange={(event) => updateFilter('category', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
              >
                <option value="">All categories</option>
                <option value="concert">Concert</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
              </select>
            </label>

            <button
              type="button"
              onClick={resetFilters}
              className="mt-auto h-[42px] rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-700 transition hover:border-slate-950 hover:text-slate-950"
            >
              Reset filters
            </button>

            <label className="text-sm font-bold text-slate-700">
              Date from
              <input
                type="date"
                value={filters.dateFrom}
                onChange={(event) => updateFilter('dateFrom', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
              />
            </label>

            <label className="text-sm font-bold text-slate-700">
              Date to
              <input
                type="date"
                value={filters.dateTo}
                onChange={(event) => updateFilter('dateTo', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
              />
            </label>

            <label className="text-sm font-bold text-slate-700">
              Minimum price
              <input
                type="number"
                min="0"
                value={filters.minPrice}
                onChange={(event) => updateFilter('minPrice', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
              />
            </label>

            <label className="text-sm font-bold text-slate-700">
              Maximum price
              <input
                type="number"
                min="0"
                value={filters.maxPrice}
                onChange={(event) => updateFilter('maxPrice', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
              />
            </label>
          </div>
        </div>

        {isLoading && <div role="status" className="rounded-2xl border border-slate-200 bg-white p-10 text-center font-bold text-slate-600">Loading events…</div>}
        {error && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center font-bold text-red-700">{error}</div>}

        {!isLoading && !error && hasSearched && events.length === 0 && (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <h2 className="text-xl font-black text-slate-950">No events match your filters</h2>
            <p className="mt-2 text-slate-600">Try changing or resetting one of the filters.</p>
          </div>
        )}

        {!isLoading && !error && !hasSearched && events.length === 0 && (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <h2 className="text-xl font-black text-slate-950">No upcoming events</h2>
            <p className="mt-2 text-slate-600">Check back soon for new experiences.</p>
          </div>
        )}

        {!isLoading && !error && events.length > 0 && (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {events.map((event) => <EventCard key={event.id} event={event} onBooked={handleBooked} />)}
          </div>
        )}
      </section>
    </main>
  )
}
