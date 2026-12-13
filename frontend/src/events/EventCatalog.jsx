import EventArt from './EventArt'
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
      className="event-card"
    >
      <EventArt category={event.category} />
      <span className="category">{event.category}</span>
      <div className="flex flex-1 flex-col p-5">
        <p className="event-date">{formatDate(event.date_time)}</p>
        <h2 className="mt-2 text-2xl font-bold">{event.name}</h2>
        <p className="mt-2 flex items-center gap-2 text-slate-600">
          <svg aria-hidden="true" width="17" height="19" viewBox="0 0 20 22" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M10 21S2 14 2 9a8 8 0 1 1 16 0c0 5-8 12-8 12Z"/><circle cx="10" cy="9" r="3"/>
          </svg>
          {event.venue}
        </p>
        <p className="mb-5 mt-3 text-sm font-semibold">
          <span className={soldOut || !upcoming ? 'text-slate-600' : event.seats_available <= 10 ? 'text-amber-800' : 'text-emerald-800'}>
            {!upcoming ? 'Booking closed' : soldOut ? 'Sold out' : event.seats_available + (event.seats_available === 1 ? ' seat left' : ' seats left')}
          </span>
        </p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <p className="text-xl font-bold">{formatPrice(event.ticket_price)}</p>
          <button
            type="button"
            disabled={soldOut || !upcoming}
            onClick={() => setBookingOpen(true)}
            className="primary rounded-xl px-5 py-3 text-sm"
          >
            {!upcoming ? 'Event started' : soldOut ? 'Unavailable' : 'Book tickets'}
          </button>
        </div>
        {bookingOpen && upcoming && (
          <TicketBookingDialog event={event} onBooked={onBooked} onClose={() => setBookingOpen(false)} />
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
      <section className="page-width pb-12">
        <header className="page-title">
          <p>Discover</p>
          <h1>Upcoming events</h1>
        </header>
        <div className="filters">
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 lg:grid-cols-4">
            <label className="text-sm font-bold text-slate-700">
              Search by name
              <input
                type="search"
                value={filters.name}
                onChange={(event) => updateFilter('name', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
                placeholder="Search events"
              />
            </label>

            <label className="text-sm font-bold text-slate-700">
              Venue
              <input
                type="search"
                value={filters.venue}
                onChange={(event) => updateFilter('venue', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
                placeholder="Any venue"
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
              Minimum price (&#8377;)
              <input
                type="number"
                min="0"
                value={filters.minPrice}
                onChange={(event) => updateFilter('minPrice', event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-amber-500"
              />
            </label>

            <label className="text-sm font-bold text-slate-700">
              Maximum price (&#8377;)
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
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => <EventCard key={event.id} event={event} onBooked={handleBooked} />)}
          </div>
        )}
      </section>
    </main>
  )
}
