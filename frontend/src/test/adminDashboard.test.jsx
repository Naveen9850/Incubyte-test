import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import AdminDashboard from '../admin/AdminDashboard'
import { AuthProvider } from '../auth/AuthContext'
import * as adminApi from '../api/adminApi'
import * as authApi from '../api/authApi'

vi.mock('../api/adminApi', () => ({
  listEvents: vi.fn(),
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  addSeats: vi.fn(),
}))

vi.mock('../api/authApi', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getCurrentUser: vi.fn(),
}))

const events = [
  {
    id: 1,
    code: 'ADMIN-001',
    name: 'Admin Tech Summit',
    venue: 'Convention Center',
    category: 'conference',
    date_time: '2027-06-15T19:30:00Z',
    ticket_price: 49.99,
    seats_available: 120,
  },
  {
    id: 2,
    code: 'ADMIN-002',
    name: 'Admin Jazz Night',
    venue: 'Grand Arena',
    category: 'concert',
    date_time: '2027-07-20T20:00:00Z',
    ticket_price: 75,
    seats_available: 0,
  },
]

function renderDashboard(role = 'admin') {
  window.localStorage.setItem('access_token', 'test-jwt')
  authApi.getCurrentUser.mockResolvedValue({ id: 9, email: 'admin@example.com', role })

  return render(
    <AuthProvider>
      <AdminDashboard />
    </AuthProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  adminApi.listEvents.mockResolvedValue(events)
  adminApi.createEvent.mockResolvedValue({
    id: 3,
    code: 'ADMIN-003',
    name: 'New Conference',
    venue: 'Tech Hall',
    category: 'conference',
    date_time: '2027-08-10T18:00:00Z',
    ticket_price: 60,
    seats_available: 50,
  })
  adminApi.updateEvent.mockResolvedValue({ ...events[0], name: 'Updated Summit' })
  adminApi.deleteEvent.mockResolvedValue(undefined)
  adminApi.addSeats.mockResolvedValue({ ...events[0], seats_available: 140 })
})

describe('admin access and listing', () => {
  it('allows an authenticated admin to access the dashboard and view existing events', async () => {
    renderDashboard('admin')

    expect(await screen.findByText('Admin Tech Summit')).toBeInTheDocument()
    expect(screen.getByText('Admin Jazz Night')).toBeInTheDocument()
    expect(adminApi.listEvents).toHaveBeenCalledTimes(1)
  })

  it('prevents regular users from accessing the dashboard', () => {
    renderDashboard('user')

    expect(screen.getByText(/administrator access required/i)).toBeInTheDocument()
    expect(adminApi.listEvents).not.toHaveBeenCalled()
  })

  it('requires authentication before displaying admin controls', () => {
    window.localStorage.clear()

    render(
      <AuthProvider>
        <AdminDashboard />
      </AuthProvider>,
    )

    expect(screen.getByText(/sign in to access the admin dashboard/i)).toBeInTheDocument()
    expect(adminApi.listEvents).not.toHaveBeenCalled()
  })

  it('shows loading, empty and API error states', async () => {
    adminApi.listEvents.mockImplementation(() => new Promise(() => {}))
    renderDashboard('admin')
    expect(screen.getByRole('status')).toHaveTextContent(/loading/i)

    adminApi.listEvents.mockResolvedValue([])
    const { unmount } = renderDashboard('admin')
    unmount()

    renderDashboard('admin')
    expect(await screen.findByText(/no events found/i)).toBeInTheDocument()

    adminApi.listEvents.mockRejectedValue(new Error('Unable to load admin events'))
    const second = renderDashboard('admin')
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to load admin events/i)
    second.unmount()
  })
})

describe('admin event create, edit, delete and add seats', () => {
  it('dismisses the named create dialog on keyboard cancellation without saving', async () => {
    renderDashboard()
    const trigger = await screen.findByRole('button', { name: /create event/i })
    await userEvent.setup().click(trigger)
    const dialog = screen.getByRole('dialog', { name: /create event/i })
    await userEvent.setup().keyboard('{Escape}')
    expect(dialog).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(adminApi.createEvent).not.toHaveBeenCalled()
  })

  it.each(['2027-06-15T19:30:47', '2027-06-16T01:00:47+05:30'])(
    'shows local time and preserves the instant when editing %s', async (date_time) => {
      adminApi.listEvents.mockResolvedValue([{ ...events[0], date_time }])
      renderDashboard()
      const user = userEvent.setup()
      await user.click(await screen.findByRole('button', { name: /edit/i }))
      const instant = new Date('2027-06-15T19:30:47Z')
      const local = screen.getByLabelText(/date and time/i).value
      expect(new Date(local).getTime()).toBe(instant.getTime() - 47000)
      await user.click(screen.getByRole('button', { name: /save event/i }))
      expect(adminApi.updateEvent).toHaveBeenCalledWith(1, expect.objectContaining({
        date_time: instant.toISOString(),
      }))
    },
  )

  it('creates a new event and refreshes the event list', async () => {
    renderDashboard('admin')
    await screen.findByText('Admin Tech Summit')

    await userEvent.setup().click(screen.getByRole('button', { name: /create event/i }))

    await userEvent.setup().type(screen.getByLabelText(/event code/i), 'ADMIN-003')
    await userEvent.setup().type(screen.getByLabelText(/event name/i), 'New Conference')
    await userEvent.setup().type(screen.getByLabelText(/venue/i), 'Tech Hall')
    await userEvent.setup().selectOptions(screen.getByLabelText(/category/i), 'conference')
    await userEvent.setup().type(screen.getByLabelText(/date and time/i), '2027-08-10T18:00')
    await userEvent.setup().type(screen.getByLabelText(/ticket price/i), '60')
    await userEvent.setup().type(screen.getByLabelText(/available seats/i), '50')

    await userEvent.setup().click(screen.getByRole('button', { name: /save event/i }))

    await waitFor(() => {
      expect(adminApi.createEvent).toHaveBeenCalledWith(expect.objectContaining({
        date_time: new Date(2027, 7, 10, 18).toISOString(),
        code: 'ADMIN-003',
        name: 'New Conference',
        venue: 'Tech Hall',
        category: 'conference',
        ticket_price: 60,
        seats_available: 50,
      }))
    })

    expect(adminApi.listEvents).toHaveBeenCalledTimes(2)
  })

  it('validates required event fields and rejects invalid prices and seats', async () => {
    renderDashboard('admin')
    await screen.findByText('Admin Tech Summit')

    await userEvent.setup().click(screen.getByRole('button', { name: /create event/i }))
    await userEvent.setup().click(screen.getByRole('button', { name: /save event/i }))

    expect(screen.getByText(/event code is required/i)).toBeInTheDocument()
    expect(screen.getByText(/event name is required/i)).toBeInTheDocument()

    await userEvent.setup().type(screen.getByLabelText(/event code/i), 'BAD-001')
    await userEvent.setup().type(screen.getByLabelText(/event name/i), 'Bad Event')
    await userEvent.setup().type(screen.getByLabelText(/venue/i), 'Bad Hall')
    await userEvent.setup().selectOptions(screen.getByLabelText(/category/i), 'concert')
    await userEvent.setup().type(screen.getByLabelText(/date and time/i), '2027-09-10T18:00')
    await userEvent.setup().type(screen.getByLabelText(/ticket price/i), '-1')
    await userEvent.setup().type(screen.getByLabelText(/available seats/i), '-2')

    await userEvent.setup().click(screen.getByRole('button', { name: /save event/i }))

    expect(screen.getByText(/positive ticket price/i)).toBeInTheDocument()
    expect(screen.getByText(/non-negative available seats/i)).toBeInTheDocument()
    expect(adminApi.createEvent).not.toHaveBeenCalled()
  })

  it('edits an existing event and refreshes event data', async () => {
    renderDashboard('admin')
    await screen.findByText('Admin Tech Summit')

    const techCard = screen.getByTestId('event-row-1')
    await userEvent.setup().click(within(techCard).getByRole('button', { name: /edit/i }))

    const name = screen.getByLabelText(/event name/i)
    await userEvent.setup().clear(name)
    await userEvent.setup().type(name, 'Updated Summit')
    await userEvent.setup().click(screen.getByRole('button', { name: /save event/i }))

    await waitFor(() => {
      expect(adminApi.updateEvent).toHaveBeenCalledWith(1, expect.objectContaining({ name: 'Updated Summit' }))
      expect(adminApi.updateEvent).toHaveBeenCalledWith(1, expect.objectContaining({ expected_seats_available: 120 }))
    })
  })

  it('deletes an event only after confirmation', async () => {
    renderDashboard('admin')
    await screen.findByText('Admin Tech Summit')

    const techCard = screen.getByTestId('event-row-1')
    await userEvent.setup().click(within(techCard).getByRole('button', { name: /delete/i }))

    expect(screen.getByText(/confirm deletion/i)).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: /cancel deletion/i }))
    expect(adminApi.deleteEvent).not.toHaveBeenCalled()

    await userEvent.setup().click(within(techCard).getByRole('button', { name: /delete/i }))
    await userEvent.setup().click(screen.getByRole('button', { name: /confirm delete/i }))

    await waitFor(() => {
      expect(adminApi.deleteEvent).toHaveBeenCalledWith(1)
    })
  })

  it('adds seats atomically and refreshes event data', async () => {
    renderDashboard('admin')
    await screen.findByText('Admin Tech Summit')

    const techCard = screen.getByTestId('event-row-1')
    await userEvent.setup().click(within(techCard).getByRole('button', { name: /add seats/i }))

    await userEvent.setup().clear(screen.getByLabelText(/seats to add/i))
    await userEvent.setup().type(screen.getByLabelText(/seats to add/i), '20')
    await userEvent.setup().click(screen.getByRole('button', { name: /add seats/i }))

    await waitFor(() => {
      expect(adminApi.addSeats).toHaveBeenCalledWith(1, 20)
    })
  })

  it('rejects invalid add-seats quantities', async () => {
    renderDashboard('admin')
    await screen.findByText('Admin Tech Summit')

    const techCard = screen.getByTestId('event-row-1')
    await userEvent.setup().click(within(techCard).getByRole('button', { name: /add seats/i }))

    await userEvent.setup().clear(screen.getByLabelText(/seats to add/i))
    await userEvent.setup().type(screen.getByLabelText(/seats to add/i), '-5')
    await userEvent.setup().click(screen.getByRole('button', { name: /add seats/i }))

    expect(screen.getByText(/seats must be a positive whole number/i)).toBeInTheDocument()
    expect(adminApi.addSeats).not.toHaveBeenCalled()
  })

  it('prevents duplicate create submissions while pending', async () => {
    let resolveCreate
    adminApi.createEvent.mockImplementation(() => new Promise((resolve) => {
      resolveCreate = resolve
    }))

    renderDashboard('admin')
    await screen.findByText('Admin Tech Summit')

    await userEvent.setup().click(screen.getByRole('button', { name: /create event/i }))
    await userEvent.setup().type(screen.getByLabelText(/event code/i), 'DUP-001')
    await userEvent.setup().type(screen.getByLabelText(/event name/i), 'Duplicate Test')
    await userEvent.setup().type(screen.getByLabelText(/venue/i), 'Test Hall')
    await userEvent.setup().selectOptions(screen.getByLabelText(/category/i), 'concert')
    await userEvent.setup().type(screen.getByLabelText(/date and time/i), '2027-10-10T18:00')
    await userEvent.setup().type(screen.getByLabelText(/ticket price/i), '30')
    await userEvent.setup().type(screen.getByLabelText(/available seats/i), '30')

    const save = screen.getByRole('button', { name: /save event/i })
    await userEvent.setup().dblClick(save)

    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)

    resolveCreate({
      id: 3,
      code: 'DUP-001',
      name: 'Duplicate Test',
      venue: 'Test Hall',
      category: 'concert',
      date_time: '2027-10-10T18:00:00Z',
      ticket_price: 30,
      seats_available: 30,
    })
  })

  it('shows API errors from create operations', async () => {
    adminApi.createEvent.mockRejectedValue(new Error('Unable to create event'))

    renderDashboard('admin')
    await screen.findByText('Admin Tech Summit')

    await userEvent.setup().click(screen.getByRole('button', { name: /create event/i }))
    await userEvent.setup().type(screen.getByLabelText(/event code/i), 'ERR-001')
    await userEvent.setup().type(screen.getByLabelText(/event name/i), 'Error Event')
    await userEvent.setup().type(screen.getByLabelText(/venue/i), 'Error Hall')
    await userEvent.setup().selectOptions(screen.getByLabelText(/category/i), 'concert')
    await userEvent.setup().type(screen.getByLabelText(/date and time/i), '2027-11-10T18:00')
    await userEvent.setup().type(screen.getByLabelText(/ticket price/i), '30')
    await userEvent.setup().type(screen.getByLabelText(/available seats/i), '30')
    await userEvent.setup().click(screen.getByRole('button', { name: /save event/i }))

    expect(await screen.findByText(/unable to create event/i)).toBeInTheDocument()
  })

  it('keeps admin controls inaccessible while the current role is unresolved', async () => {
    window.localStorage.setItem('access_token', 'test-jwt')

    let resolveUser
    authApi.getCurrentUser.mockImplementation(() => new Promise((resolve) => {
      resolveUser = resolve
    }))

    render(
      <AuthProvider>
        <AdminDashboard />
      </AuthProvider>,
    )

    expect(screen.getByText(/loading administrator access/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /create event/i })).not.toBeInTheDocument()

    resolveUser({ id: 9, email: 'member@example.com', role: 'user' })

    await waitFor(() => {
      expect(screen.getByText(/administrator access required/i)).toBeInTheDocument()
    })
    expect(adminApi.listEvents).not.toHaveBeenCalled()
  })
})
