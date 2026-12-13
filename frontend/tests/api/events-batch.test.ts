import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { handleBatchEvents, THROTTLE_MS } from '../../api/_lib/events.ts'

const hamilton = JSON.parse(
  readFileSync(new URL('../../fixtures/ticketmaster/discovery-hamilton.json', import.meta.url), 'utf8'),
)
const rent = {
  _embedded: { events: [{
    id: 'evt-rent', name: 'RENT', url: 'https://www.ticketmaster.com/event/evt-rent',
    dates: { start: { localDate: '2026-10-30', localTime: '20:00:00' } },
    _embedded: { venues: [{ name: 'Nederlander', city: { name: 'Chicago' }, state: { stateCode: 'IL' } }] },
  }] },
}
const KEY = 'sekrit-key-1234567890'
const now = () => new Date('2026-10-26T12:00:00Z')

function setup(failRent = false) {
  const fetchMock = vi.fn(async (u: RequestInfo | URL) => {
    const kw = new URL(String(u)).searchParams.get('keyword')
    if (kw === 'Hadestown') throw new Error('network')
    if (kw === 'Rent' && failRent) return new Response('no', { status: 500 })
    return new Response(JSON.stringify(kw === 'Rent' ? rent : hamilton), { status: 200 })
  })
  const sleeps: number[] = []
  return {
    fetchMock, sleeps,
    deps: {
      fetch: fetchMock as unknown as typeof fetch, apiKey: KEY, now,
      sleep: async (ms: number) => void sleeps.push(ms), cache: new Map(),
    },
  }
}
const ids = async (r: Response) => (await r.json()).events.map((e: { id: string }) => e.id)

describe('batch events', () => {
  it('merges shows soonest-first with slug attached', async () => {
    const { deps } = setup()
    const body = await (await handleBatchEvents('hamilton,rent', deps)).json()
    expect(body.events.map((e: { id: string }) => e.id)).toEqual(['evt-rent', 'evt-early', 'evt-notime', 'evt-late'])
    expect(body.events[0].slug).toBe('rent')
    expect(body.events[1].slug).toBe('hamilton')
    expect(body.failed).toEqual([])
  })

  it('drops a failing slug, keeps the others, reports it in failed', async () => {
    const { deps } = setup()
    const res = await handleBatchEvents('hamilton,hadestown,rent', deps)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.failed).toEqual(['hadestown'])
    expect(body.events[0].id).toBe('evt-rent')
    expect(body.events.every((e: { slug: string }) => e.slug !== 'hadestown')).toBe(true)
  })

  it('drops an upstream 500 too', async () => {
    const { deps } = setup(true)
    const body = await (await handleBatchEvents('hamilton,rent', deps)).json()
    expect(body.failed).toEqual(['rent'])
    expect(body.events).toHaveLength(3)
  })

  it('throttles: one start per 200 ms, none before the first', async () => {
    const { deps, sleeps } = setup()
    await handleBatchEvents('hamilton,rent,the-lion-king,hadestown', deps)
    expect(sleeps).toEqual([THROTTLE_MS, THROTTLE_MS, THROTTLE_MS])
    expect(THROTTLE_MS).toBeGreaterThanOrEqual(200)
  })

  it('serves repeats from cache without refetching or sleeping', async () => {
    const { deps, fetchMock, sleeps } = setup()
    await handleBatchEvents('hamilton,rent', deps)
    sleeps.length = 0
    const second = await handleBatchEvents('rent,hamilton', deps)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(sleeps).toEqual([])
    expect(await ids(second)).toHaveLength(4)
  })

  it('does not cache failures', async () => {
    const { deps, fetchMock } = setup()
    await handleBatchEvents('hadestown', deps)
    await handleBatchEvents('hadestown', deps)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('dedupes slugs and ignores unknown ones without fetching them', async () => {
    const { deps, fetchMock } = setup()
    const body = await (await handleBatchEvents('rent,rent,not-a-show', deps)).json()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(body.events).toHaveLength(1)
  })

  it('400 on missing, malformed or oversized slugs', async () => {
    const { deps } = setup()
    for (const p of [null, '', ',', 'Bad Slug', 'a'.repeat(1) + ',' + Array(25).fill('rent').map((s, i) => s + i).join(',')]) {
      expect((await handleBatchEvents(p, deps)).status).toBe(400)
    }
  })

  it('empty events with reason when key unset, no fetch', async () => {
    const { deps, fetchMock } = setup()
    const res = await handleBatchEvents('rent', { ...deps, apiKey: undefined })
    expect((await res.json()).events).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sets short Cache-Control on success', async () => {
    const { deps } = setup()
    expect((await handleBatchEvents('rent', deps)).headers.get('cache-control')).toMatch(/s-maxage=900/)
  })
})
