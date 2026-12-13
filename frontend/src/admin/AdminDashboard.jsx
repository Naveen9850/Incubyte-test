import Modal from '../Modal'
import { useEffect, useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import * as adminApi from '../api/adminApi'
import { apiDate, localMinute } from '../events/eventTime'

const EMPTY_EVENT = {
  code: '',
  name: '',
  venue: '',
  category: 'concert',
  date_time: '',
  ticket_price: '',
  seats_available: '',
}

function getErrorMessage(error) {
  return error?.response?.data?.detail || error?.message || 'Unable to complete the request.'
}

function formatDate(value) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(apiDate(value))
}

function formatPrice(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value)
}

export default function AdminDashboard() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const [events, setEvents] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [form, setForm] = useState(EMPTY_EVENT)
  const [formErrors, setFormErrors] = useState({})
  const [operationError, setOperationError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [deletingEvent, setDeletingEvent] = useState(null)
  const [addingSeatsEvent, setAddingSeatsEvent] = useState(null)
  const [seatsToAdd, setSeatsToAdd] = useState('')
  const [seatsError, setSeatsError] = useState('')

  const refreshEvents = async () => {
    setIsLoading(true)
    setError('')
    try {
      const items = await adminApi.listEvents()
      setEvents(items)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (authLoading || !isAuthenticated || user?.role !== 'admin') return undefined
    refreshEvents()
  }, [authLoading, isAuthenticated, user])

  if (!window.localStorage.getItem('access_token')) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-24 text-center">
        <h1 className="text-3xl font-black text-slate-950">Sign in to access the admin dashboard</h1>
      </main>
    )
  }

  if (user?.role !== 'admin') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-24 text-center">
        <div role="status" className="mb-4 text-sm font-bold text-slate-600">Loading administrator access…</div>
        <h1 className="text-3xl font-black text-slate-950">Administrator access required</h1>
      </main>
    )
  }

  const openCreate = () => {
    setEditingEvent(null)
    setForm(EMPTY_EVENT)
    setFormErrors({})
    setOperationError('')
    setFormOpen(true)
  }

  const openEdit = (event) => {
    setEditingEvent(event)
    setForm({
      code: event.code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      date_time: event.date_time ? localMinute(event.date_time) : '',
      ticket_price: String(event.ticket_price),
      seats_available: String(event.seats_available),
    })
    setFormErrors({})
    setOperationError('')
    setFormOpen(true)
  }

  const validateForm = () => {
    const errors = {}
    if (!form.code.trim()) errors.code = 'Event code is required.'
    if (!form.name.trim()) errors.name = 'Event name is required.'
    if (!form.venue.trim()) errors.venue = 'Venue is required.'
    if (!form.category) errors.category = 'Category is required.'
    if (!form.date_time) errors.dateTime = 'Date and time is required.'

    const price = Number(form.ticket_price)
    if (!Number.isFinite(price) || price <= 0) errors.ticketPrice = 'A positive ticket price is required.'

    const seats = Number(form.seats_available)
    if (!Number.isInteger(seats) || seats < 0) errors.seats = 'Non-negative available seats are required.'

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  const submitEvent = async (submitEvent) => {
    submitEvent.preventDefault()
    if (isSubmitting) return
    setOperationError('')
    if (!validateForm()) return

    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category,
      // Keep the original seconds and offset choice when only other fields change.
      date_time: editingEvent && localMinute(editingEvent.date_time) === form.date_time
        ? apiDate(editingEvent.date_time).toISOString()
        : new Date(form.date_time).toISOString(),
      ticket_price: Number(form.ticket_price),
      seats_available: Number(form.seats_available),
    }

    setIsSubmitting(true)
    try {
      if (editingEvent) {
        await adminApi.updateEvent(editingEvent.id, {
          ...payload,
          expected_seats_available: editingEvent.seats_available,
        })
      } else {
        await adminApi.createEvent(payload)
      }
      await refreshEvents()
      setFormOpen(false)
    } catch (requestError) {
      setOperationError(getErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  const confirmDelete = async () => {
    if (!deletingEvent || isSubmitting) return
    setIsSubmitting(true)
    setOperationError('')
    try {
      await adminApi.deleteEvent(deletingEvent.id)
      setDeletingEvent(null)
      await refreshEvents()
    } catch (requestError) {
      setOperationError(getErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  const submitSeats = async (submitEvent) => {
    submitEvent.preventDefault()
    if (!addingSeatsEvent || isSubmitting) return

    const seats = Number(seatsToAdd)
    if (!Number.isInteger(seats) || seats <= 0) {
      setSeatsError('Seats must be a positive whole number.')
      return
    }

    setSeatsError('')
    setIsSubmitting(true)
    try {
      await adminApi.addSeats(addingSeatsEvent.id, seats)
      await refreshEvents()
      setAddingSeatsEvent(null)
      setSeatsToAdd('')
    } catch (requestError) {
      setSeatsError(getErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <section className="border-b border-slate-200 bg-slate-950 px-4 py-12 text-white">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm font-bold uppercase tracking-[0.24em] text-amber-400">Administration</p>
          <h1 className="mt-3 text-4xl font-black tracking-tight">Event management</h1>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-black text-slate-950">Existing events</h2>
          <button type="button" onClick={openCreate} className="rounded-xl bg-amber-500 px-4 py-3 font-bold text-slate-950 hover:bg-amber-400">
            Create event
          </button>
        </div>

        {operationError && !formOpen && (
          <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 font-bold text-red-700">
            {operationError}
          </div>
        )}

        {isLoading && <div role="status" className="rounded-2xl border border-slate-200 bg-white p-10 text-center font-bold text-slate-600">Loading events…</div>}
        {!isLoading && error && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center font-bold text-red-700">{error}</div>}

        {!isLoading && !error && events.length === 0 && (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <h2 className="text-xl font-black text-slate-950">No events found</h2>
          </div>
        )}

        {!isLoading && !error && events.length > 0 && (
          <div className="space-y-4">
            {events.map((event) => (
              <article key={event.id} data-testid={`event-row-${event.id}`} className="grid gap-5 rounded-3xl border border-slate-200 bg-white p-5 md:grid-cols-[1fr_auto]">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">{event.code}</p>
                  <h3 className="mt-1 text-xl font-black text-slate-950">{event.name}</h3>
                  <p className="mt-2 text-sm font-semibold text-slate-700">{event.venue} · {event.category}</p>
                  <p className="mt-1 text-sm text-slate-500">{formatDate(event.date_time)} · {formatPrice(event.ticket_price)} · {event.seats_available} seats</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  <button type="button" onClick={() => openEdit(event)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700">Edit</button>
                  <button type="button" onClick={() => setDeletingEvent(event)} className="rounded-xl border border-red-200 px-3 py-2 text-sm font-bold text-red-700">Delete</button>
                  <button
                    type="button"
                    onClick={() => setAddingSeatsEvent(event)}
                    aria-hidden={addingSeatsEvent ? 'true' : undefined}
                    className="rounded-xl border border-amber-300 px-3 py-2 text-sm font-bold text-amber-700"
                  >
                    Add seats
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {formOpen && (
        <Modal title={editingEvent ? 'Edit event' : 'Create event'} onDismiss={() => !isSubmitting && setFormOpen(false)}>
          <form onSubmit={submitEvent} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6" noValidate>
            <h2 className="text-2xl font-black text-slate-950">{editingEvent ? 'Edit event' : 'Create event'}</h2>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-slate-700">Event code
                <input aria-label="Event code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
                {formErrors.code && <p className="mt-2 text-sm font-bold text-red-600">{formErrors.code}</p>}
              </label>
              <label className="text-sm font-bold text-slate-700">Event name
                <input aria-label="Event name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
                {formErrors.name && <p className="mt-2 text-sm font-bold text-red-600">{formErrors.name}</p>}
              </label>
              <label className="text-sm font-bold text-slate-700">Venue
                <input aria-label="Venue" value={form.venue} onChange={(event) => setForm({ ...form, venue: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
                {formErrors.venue && <p className="mt-2 text-sm font-bold text-red-600">{formErrors.venue}</p>}
              </label>
              <label className="text-sm font-bold text-slate-700">Category
                <select aria-label="Category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5">
                  <option value="concert">Concert</option>
                  <option value="conference">Conference</option>
                  <option value="sports">Sports</option>
                  <option value="theatre">Theatre</option>
                </select>
              </label>
              <label className="text-sm font-bold text-slate-700">Date and time
                <input aria-label="Date and time" type="datetime-local" value={form.date_time} onChange={(event) => setForm({ ...form, date_time: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
                {formErrors.dateTime && <p className="mt-2 text-sm font-bold text-red-600">{formErrors.dateTime}</p>}
              </label>
              <label className="text-sm font-bold text-slate-700">Ticket price
                <input aria-label="Ticket price" type="number" step="0.01" min="0" value={form.ticket_price} onChange={(event) => setForm({ ...form, ticket_price: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
                {formErrors.ticketPrice && <p className="mt-2 text-sm font-bold text-red-600">{formErrors.ticketPrice}</p>}
              </label>
              <label className="text-sm font-bold text-slate-700">Available seats
                <input aria-label="Available seats" type="number" min="0" step="1" value={form.seats_available} onChange={(event) => setForm({ ...form, seats_available: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
                {formErrors.seats && <p className="mt-2 text-sm font-bold text-red-600">{formErrors.seats}</p>}
              </label>
            </div>

            {operationError && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{operationError}</p>}

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-300 px-4 py-3 font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="rounded-xl bg-slate-950 px-4 py-3 font-bold text-white disabled:opacity-60">{isSubmitting ? 'Saving…' : 'Save event'}</button>
            </div>
          </form>
        </Modal>
      )}

      {deletingEvent && (
        <Modal title="Confirm deletion" onDismiss={() => !isSubmitting && setDeletingEvent(null)}>
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-center">
            <h2 className="text-xl font-black text-slate-950">Confirm deletion</h2>
            <p className="mt-2 text-slate-600">Delete {deletingEvent.name}?</p>
            {operationError && <p role="alert" className="mt-4 text-sm font-bold text-red-600">{operationError}</p>}
            <div className="mt-6 flex justify-center gap-3">
              <button type="button" onClick={() => setDeletingEvent(null)} className="rounded-xl border border-slate-300 px-4 py-3 font-bold">Cancel deletion</button>
              <button type="button" onClick={confirmDelete} disabled={isSubmitting} className="rounded-xl bg-red-600 px-4 py-3 font-bold text-white disabled:opacity-60">{isSubmitting ? 'Deleting…' : 'Confirm delete'}</button>
            </div>
          </div>
        </Modal>
      )}

      {addingSeatsEvent && (
        <Modal title="Add seats" onDismiss={() => !isSubmitting && setAddingSeatsEvent(null)}>
          <form onSubmit={submitSeats} className="w-full max-w-md rounded-3xl bg-white p-6" noValidate>
            <h2 className="text-xl font-black text-slate-950">Add seats</h2>
            <p className="mt-2 text-slate-600">{addingSeatsEvent.name}</p>
            <label className="mt-5 block text-sm font-bold text-slate-700">Seats to add
              <input aria-label="Seats to add" type="number" min="1" step="1" value={seatsToAdd} onChange={(event) => setSeatsToAdd(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
            </label>
            {seatsError && <p className="mt-2 text-sm font-bold text-red-600">{seatsError}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setAddingSeatsEvent(null)} className="rounded-xl border border-slate-300 px-4 py-3 font-bold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="rounded-xl bg-amber-500 px-4 py-3 font-bold disabled:opacity-60">{isSubmitting ? 'Adding…' : 'Add seats'}</button>
            </div>
          </form>
        </Modal>
      )}
    </main>
  )
}
