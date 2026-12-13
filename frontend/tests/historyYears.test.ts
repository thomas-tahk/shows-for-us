import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { load } from 'js-yaml'
import { parseWriteup } from '../src/data/writeup'

const dir = join(__dirname, '..', 'content/shows')
const files = readdirSync(dir).filter((f) => f.endsWith('.yaml'))
type Chapter = { chapter: string; text: string; years?: string }
const read = (f: string) => load(readFileSync(join(dir, f), 'utf8')) as { history: Chapter[] } & Record<string, unknown>
const yearsIn = (s: string) => s.match(/\b(?:1[89]|20)\d{2}\b/g) ?? []

describe('history years', () => {
  it('accepts a year or "A to B", rejects other shapes and a backwards range', () => {
    const good = read('hamilton.yaml')
    const withYears = (years: string) => parseWriteup({ ...good, history: [{ ...good.history[0], years }, good.history[1]] })
    expect(withYears('2016').ok).toBe(true)
    expect(withYears('2015 to 2017').ok).toBe(true)
    for (const bad of ['2015-2017', 'early 2015', '2017 to 2015', '']) {
      const r = withYears(bad)
      expect(r.ok ? [] : r.errors).toContain(
        bad === '' ? 'history[0].years: required non-empty string' : 'history[0].years: must be "YYYY" or "YYYY to YYYY", first year not after the second',
      )
    }
  })

  describe.each(files)('%s', (f) => {
    const { history } = read(f)
    it('has years only from show events the text states: every year shown appears in the text', () => {
      for (const h of history) {
        const stated = yearsIn(h.text)
        if (h.years === undefined) continue
        expect(stated.length, `${h.chapter}: years without a stated year`).toBeGreaterThan(0)
        const shown = yearsIn(h.years)
        expect(shown.length, h.chapter).toBeGreaterThan(0)
        for (const y of shown) expect(stated, `${h.chapter}: ${y}`).toContain(y)
      }
    })
  })
})
