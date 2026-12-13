import { afterEach, describe, expect, it, vi } from 'vitest'
import { shardOf } from './catalogShow'
import { fetchPerson, personShardUrl } from './person'

const reply = (init: ResponseInit & { body?: string }) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(init.body ?? '', init)))
afterEach(() => vi.unstubAllGlobals())

describe('fetchPerson', () => {
  it('builds the shard url from the qid', () => {
    expect(personShardUrl('Q1646482')).toBe(`/people/${shardOf('Q1646482')}.json`)
  })

  it('returns the person for a qid in the shard', async () => {
    reply({ body: JSON.stringify({ live: true, people: { Q1: { qid: 'Q1', name: 'A' } } }), headers: { 'content-type': 'application/json' } })
    expect(await fetchPerson('Q1')).toMatchObject({ name: 'A' })
  })

  it('returns null for a qid not in the shard, a 404 and the SPA fallback; throws on 500', async () => {
    reply({ body: JSON.stringify({ people: {} }) })
    expect(await fetchPerson('Q2')).toBeNull()
    reply({ status: 404 })
    expect(await fetchPerson('Q2')).toBeNull()
    reply({ body: '<html>', headers: { 'content-type': 'text/html' } })
    expect(await fetchPerson('Q2')).toBeNull()
    reply({ status: 500 })
    await expect(fetchPerson('Q2')).rejects.toThrow()
  })
})
