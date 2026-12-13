import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import EventCatalog from '../events/EventCatalog'
import { AuthProvider } from '../auth/AuthContext'
import * as eventApi from '../api/eventApi'
import { bookEvent } from '../api/bookingApi'

vi.mock('../api/bookingApi', () => ({ bookEvent: vi.fn() }))
import * as authApi from '../api/authApi'

vi.mock('../api/eventApi', () => ({
  listUpcomingEvents: vi.fn(),
  searchEvents: vi.fn(),
}))

vi.mock('../api/authApi', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getCurrentUser: vi.fn(),
}))

const futureDate = '2027-06-15T19:30:00Z'

const events = [
  {
    id: 1,
    code: 'TECH-2027',
    name: 'Future Tech Summit',
    venue: 'Convention Center',
    category: 'conference',
    date_time: futureDate,
    ticket_price: 49.99,
    seats_available: 120,
  },
  {
    id: 2,
    code: 'JAZZ-2027',
    name: 'Jazz Under the Stars',
    venue: 'Grand Arena',
    category: 'concert',
    date_time: '2027-07-20T20:00:00Z',
    ticket_price: 75,
    seats_available: 0,
  },
]

function renderCatalog() {
  window.localStorage.setItem('access_token', 'test-jwt')
  authApi.getCurrentUser.mockResolvedValue({ id: 1, email: 'member@example.com', role: 'user' })

  return render(
    <AuthProvider>
      <EventCatalog />
    </AuthProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  eventApi.listUpcomingEvents.mockResolvedValue(events)
  eventApi.searchEvents.mockResolvedValue(events)
})

describe('event listing', () => {
  it('keeps confirmation visible after the final seats sell and returns to the catalog', async () => {
    eventApi.listUpcomingEvents.mockResolvedValue([{ ...events[0], seats_available: 2 }])
    bookEvent.mockResolvedValue({ event_id: 1, tickets: 2, total_price: 99.98 })
    const user = userEvent.setup()
    renderCatalog()
    await user.click(await screen.findByRole('button', { name: /book tickets/i }))
    const dialog = screen.getByRole('dialog', { name: /book tickets/i })
    await user.click(within(dialog).getByRole('button', { name: /increase/i }))
    expect(within(dialog).getByRole('button', { name: /increase/i })).toBeDisabled()
    expect(within(dialog).getByText(/99\.98/)).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }))
    expect(await within(dialog).findByText(/booking confirmed/i)).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: /close/i }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText(/sold out/i)).toBeVisible()
  })

  it('fetches and displays upcoming events with all assessment fields', async () => {
    renderCatalog()

    expect(await screen.findByText('Future Tech Summit')).toBeInTheDocument()
    expect(screen.getByText('Jazz Under the Stars')).toBeInTheDocument()

    const techCard = screen.getByTestId('event-card-1')
    expect(within(techCard).getByText(/conference/i)).toBeInTheDocument()
    expect(within(techCard).getByText(/Convention Center/i)).toBeInTheDocument()
    expect(within(techCard).getByText(/49\.99/)).toBeInTheDocument()
    expect(within(techCard).getByText(/120/i)).toBeInTheDocument()
  })

  it('shows a sold-out indication when seats are zero', async () => {
    renderCatalog()

    const jazzCard = await screen.findByTestId('event-card-2')
    expect(within(jazzCard).getByText(/sold out/i)).toBeInTheDocument()
  })

  it('shows a loading state while events are fetched', () => {
    eventApi.listUpcomingEvents.mockImplementation(() => new Promise(() => {}))
    renderCatalog()

    expect(screen.getByRole('status')).toHaveTextContent(/loading/i)
  })

  it('shows an empty state when no upcoming events exist', async () => {
    eventApi.listUpcomingEvents.mockResolvedValue([])
    renderCatalog()

    expect(await screen.findByText(/no upcoming events/i)).toBeInTheDocument()
  })

  it('shows an API error state when events cannot be loaded', async () => {
    eventApi.listUpcomingEvents.mockRejectedValue(new Error('Unable to load events'))
    renderCatalog()

    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to load events/i)
  })

  it('requires authentication before loading events', () => {
    window.localStorage.clear()
    render(
      <AuthProvider>
        <EventCatalog />
      </AuthProvider>,
    )

    expect(screen.getByText(/sign in to view events/i)).toBeInTheDocument()
    expect(eventApi.listUpcomingEvents).not.toHaveBeenCalled()
  })
})

describe('event search and filters', () => {
  it('searches by event name', async () => {
    renderCatalog()
    await screen.findByText('Future Tech Summit')

    await userEvent.setup().type(screen.getByLabelText(/search by name/i), 'Future')
    await waitFor(() => {
      expect(eventApi.searchEvents).toHaveBeenCalledWith(expect.objectContaining({ name: 'Future' }))
    })
  })

  it('filters by venue and category', async () => {
    renderCatalog()
    await screen.findByText('Future Tech Summit')

    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/venue/i), 'Convention')
    await user.selectOptions(screen.getByLabelText(/category/i), 'conference')

    await waitFor(() => {
      expect(eventApi.searchEvents).toHaveBeenCalledWith(expect.objectContaining({
        venue: 'Convention',
        category: 'conference',
      }))
    })
  })

  it('filters by date and price ranges', async () => {
    renderCatalog()
    await screen.findByText('Future Tech Summit')

    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/date from/i), '2027-06-01')
    await user.type(screen.getByLabelText(/date to/i), '2027-08-31')
    await user.type(screen.getByLabelText(/minimum price/i), '40')
    await user.type(screen.getByLabelText(/maximum price/i), '80')

    await waitFor(() => {
      expect(eventApi.searchEvents).toHaveBeenCalledWith(expect.objectContaining({
        dateFrom: '2027-06-01',
        dateTo: '2027-08-31',
        minPrice: 40,
        maxPrice: 80,
      }))
    })
  })

  it('combines filters and resets them', async () => {
    renderCatalog()
    await screen.findByText('Future Tech Summit')

    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/search by name/i), 'Jazz')
    await user.selectOptions(screen.getByLabelText(/category/i), 'concert')
    await user.type(screen.getByLabelText(/maximum price/i), '100')

    await waitFor(() => {
      expect(eventApi.searchEvents).toHaveBeenCalledWith(expect.objectContaining({
        name: 'Jazz',
        category: 'concert',
        maxPrice: 100,
      }))
    })

    await user.click(screen.getByRole('button', { name: /reset filters/i }))

    expect(screen.getByLabelText(/search by name/i)).toHaveValue('')
    expect(screen.getByLabelText(/category/i)).toHaveValue('')
    expect(screen.getByLabelText(/maximum price/i)).toHaveValue(null)
  })

  it('shows an empty search result state', async () => {
    renderCatalog()
    await screen.findByText('Future Tech Summit')
    eventApi.searchEvents.mockResolvedValue([])

    await userEvent.setup().type(screen.getByLabelText(/search by name/i), 'No Match')

    expect(await screen.findByText(/no events match/i)).toBeInTheDocument()
  })

  it('shows a search API error state', async () => {
    renderCatalog()
    await screen.findByText('Future Tech Summit')
    eventApi.searchEvents.mockRejectedValue(new Error('Search unavailable'))

    await userEvent.setup().type(screen.getByLabelText(/search by name/i), 'Tech')

    expect(await screen.findByRole('alert')).toHaveTextContent(/search unavailable/i)
  })
})

it('disables booking and labels an already started event with seats', async () => {
  eventApi.listUpcomingEvents.mockResolvedValue([{ ...events[0], date_time: '2020-01-01T00:00:00Z' }])
  renderCatalog()
  expect(await screen.findByRole('button', { name: /event started/i })).toBeDisabled()
})

it('closes the booking form at the exact start without a page refresh', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  try {
    vi.setSystemTime(new Date(Date.parse(futureDate) - 1000))
    await act(async () => { renderCatalog() })
    fireEvent.click(screen.getByRole('button', { name: /book tickets/i }))
    expect(screen.getByLabelText(/ticket quantity/i)).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.queryByLabelText(/ticket quantity/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /event started/i })).toBeDisabled()
  } finally {
    vi.useRealTimers()
  }
})
