import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { load } from 'js-yaml'
import { parseCuratedPerson } from '../src/data/curatedPerson'
import { isBannedSource } from '../src/data/bannedSources'
import { getCuratedSentences } from '../src/data/loadPeopleSummaries'

const root = join(__dirname, '..')
const index = JSON.parse(readFileSync(join(root, 'public/people/index.json'), 'utf8')) as {
  people: Record<string, unknown>
}
const known = new Set(Object.keys(index.people))
const KNOWN_QID = 'Q1010077' // Péter Geszti, first entry of the people index
const fixture = (name: string) => load(readFileSync(join(root, 'fixtures/content/people', name), 'utf8'))
const errorsOf = (r: ReturnType<typeof parseCuratedPerson>) => (r.ok ? [] : r.errors)

describe('curated person summaries', () => {
  it('accepts a valid fixture', () => {
    const r = parseCuratedPerson(fixture('valid.yaml'), KNOWN_QID, known)
    expect(r.ok && r.value.sentences).toHaveLength(1)
  })

  it('rejects an unsourced sentence, naming the field', () => {
    const r = parseCuratedPerson(fixture('unsourced.yaml'), KNOWN_QID, known)
    expect(errorsOf(r)).toContain('sentences[0].source: required non-empty string')
  })

  it('rejects a banned-domain source', () => {
    const r = parseCuratedPerson(fixture('banned-source.yaml'), KNOWN_QID, known)
    expect(errorsOf(r).join()).toMatch(/sentences\[0\]\.source: banned domain/)
  })

  it('rejects sources_opened missing or false', () => {
    const missing = parseCuratedPerson(fixture('not-opened.yaml'), KNOWN_QID, known)
    expect(errorsOf(missing).join()).toMatch(/sources_opened/)
    const valid = fixture('valid.yaml') as object
    const off = parseCuratedPerson({ ...valid, sources_opened: false }, KNOWN_QID, known)
    expect(errorsOf(off).join()).toMatch(/sources_opened/)
  })

  it('rejects a qid not in the people index', () => {
    const r = parseCuratedPerson(fixture('valid.yaml'), 'Q999999999', known)
    expect(errorsOf(r)).toContain('qid: Q999999999 is not in the people index')
  })

  it('matches banned domains and subdomains, not look-alikes', () => {
    expect(isBannedSource('https://www.playbill.com/person/x')).toBe(true)
    expect(isBannedSource('https://broadwayworld.com/x')).toBe(true)
    expect(isBannedSource('https://notibdb.com/x')).toBe(false)
    expect(isBannedSource('https://en.wikipedia.org/wiki/X')).toBe(false)
  })

  describe('real content/people folder', () => {
    const dir = join(root, 'content/people')
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.yaml')) : []
    it.each(files)('%s passes', (f) => {
      const r = parseCuratedPerson(load(readFileSync(join(dir, f), 'utf8')), f.replace(/\.yaml$/, ''), known)
      expect(errorsOf(r)).toEqual([])
    })
    it('loader returns an empty list for a person with no summary', () => {
      expect(getCuratedSentences('Q1')).toEqual([])
    })
  })
})
