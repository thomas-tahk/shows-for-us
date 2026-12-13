import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkSources, pageContains, personSources, showSources, type PageFetcher } from '../scripts/check-sources-lib.ts'

const html = readFileSync(join(__dirname, '../fixtures/check-sources/page.html'), 'utf8')

describe('pageContains', () => {
  it('matches a name across entities, accents and case', () => {
    expect(pageContains(html, 'Renée Elise Goldsberry')).toBe(true)
    expect(pageContains(html, 'renee elise goldsberry')).toBe(true)
  })
  it('matches a title inside a link', () => {
    expect(pageContains(html, 'Hamilton')).toBe(true)
  })
  it('ignores script content and partial words', () => {
    expect(pageContains(html, 'Nobody Here')).toBe(false)
    expect(pageContains(html, 'Gold')).toBe(false)
  })
  it('never matches an empty needle', () => {
    expect(pageContains(html, '')).toBe(false)
  })
})

describe('source collection', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-sources-'))
  writeFileSync(join(dir, 'Q1.yaml'), 'sources_opened: true\nsentences:\n  - text: x\n    source: https://example.org/a\n')
  it('reads person sources with the indexed name', () => {
    expect(personSources(dir, { Q1: 'Ann Example' })).toEqual([{ file: 'people/Q1.yaml', url: 'https://example.org/a', needle: 'Ann Example' }])
  })
  it('reads nested show sources with the title', () => {
    const d = mkdtempSync(join(tmpdir(), 'check-shows-'))
    writeFileSync(join(d, 's.yaml'), 'title: Show X\nhistory:\n  - source: https://example.org/h\ntickets:\n  source: https://example.org/t\n')
    expect(showSources(d).map((r) => [r.url, r.needle])).toEqual([['https://example.org/h', 'Show X'], ['https://example.org/t', 'Show X']])
  })
})

describe('checkSources', () => {
  const pages: Record<string, { status: number; body: string }> = {
    'https://e.org/ok': { status: 200, body: html },
    'https://e.org/gone': { status: 404, body: '' },
    'https://e.org/wrong': { status: 200, body: '<p>Someone else</p>' },
  }
  const fetchPage: PageFetcher = async (u) => {
    if (u === 'https://e.org/boom') throw new Error('timeout')
    return pages[u]
  }
  const ref = (url: string) => ({ file: 'people/Q1.yaml', url, needle: 'Hamilton' })

  it('judges status, name and fetch errors', async () => {
    const v = await checkSources(['ok', 'gone', 'wrong', 'boom'].map((p) => ref(`https://e.org/${p}`)), fetchPage)
    expect(v.map((x) => [x.ok, x.reason])).toEqual([
      [true, 'ok'],
      [false, 'HTTP 404'],
      [false, 'page lacks "Hamilton"'],
      [false, 'fetch failed: timeout'],
    ])
  })
  it('fetches a repeated URL once', async () => {
    let n = 0
    const counting: PageFetcher = async (u) => (n++, fetchPage(u))
    await checkSources([ref('https://e.org/ok'), { ...ref('https://e.org/ok'), file: 'people/Q2.yaml' }], counting)
    expect(n).toBe(1)
  })
})
