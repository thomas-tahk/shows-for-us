import { describe, expect, it } from 'vitest'
import { nextPerShow, type NextEvent } from './useNextEvents'

const ev = (slug: string, date: string): NextEvent => ({
  slug, id: slug + date, name: slug, date, time: null, url: 'u', venue: null, city: null, state: null,
})

describe('nextPerShow', () => {
  it('keeps the first (soonest) event of each show, order preserved', () => {
    const out = nextPerShow([ev('a', '2026-01-01'), ev('b', '2026-01-02'), ev('a', '2026-01-03')])
    expect(out.map(e => e.slug + e.date)).toEqual(['a2026-01-01', 'b2026-01-02'])
  })
  it('empty in, empty out', () => expect(nextPerShow([])).toEqual([]))
})
