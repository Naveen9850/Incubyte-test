import { afterEach, expect, it, vi } from 'vitest'
import { apiRequest } from '../api/apiClient'

afterEach(() => vi.unstubAllGlobals())

it.each([
  [{ detail: [
    { loc: ['body', 'ticket_price'], msg: 'Must be positive' },
    { loc: ['body', 'name'], msg: 'Required' },
  ] }, 'ticket price: Must be positive. name: Required'],
  [{ detail: 'Event code already exists' }, 'Event code already exists'],
  ['Request denied', 'Request denied'],
  [{ detail: { unexpected: true } }, 'Try again'],
  [null, 'Try again'],
])('provides renderable message and detail for %j', async (data, message) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data, { status: 422 })))
  await expect(apiRequest('/events', {}, 'Try again')).rejects.toMatchObject({
    status: 422, message, response: { data: { detail: message } },
  })
})

it('uses the fallback for malformed JSON error bodies', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{', {
    status: 502, headers: { 'Content-Type': 'application/json' },
  })))
  await expect(apiRequest('/events', {}, 'Try again')).rejects.toMatchObject({
    status: 502, message: 'Try again',
  })
})
