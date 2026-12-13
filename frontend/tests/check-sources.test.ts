import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BOT_BLOCKED_HOSTS, checkSources, pageContains, personSources, showSources, type PageFetcher } from '../scripts/check-sources-lib.ts'

const html = readFileSync(join(__dirname, '../fixtures/check-sources/page.html'), 'utf8')

describe('pageContains', () => {
  it('matches a name across entities, accents and case', () => {
    expect(pageContains(html, 'Renée Elise Goldsberry')).toBe(true)
    expect(pageContains(html, 'renee elise goldsberry')).toBe(true)
  })
  it('decodes a named entity that appears only in the body', () => {
    const body = readFileSync(join(__dirname, '../fixtures/check-sources/entity-body-only.html'), 'utf8')
    expect(pageContains(body, 'Café Society')).toBe(true)
    expect(pageContains(body, 'Cafe Society')).toBe(true)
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
  it('treats a leading "The" in the needle as optional', () => {
    const page = '<p>Phantom of the Opera tour dates</p>'
    expect(pageContains(page, 'The Phantom of the Opera')).toBe(true)
    expect(pageContains(page, 'The Lion King')).toBe(false)
    expect(pageContains('<p>The</p>', 'The')).toBe(true)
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

describe('show write-up needles', () => {
  it('uses the person name for creators and cast, the title elsewhere', () => {
    const d = mkdtempSync(join(tmpdir(), 'check-needles-'))
    writeFileSync(
      join(d, 's.yaml'),
      'title: Show X\ncreators:\n  - name: Ann A\n    source: https://e.org/c\noriginal_cast:\n  - person: Bo B\n    source: https://e.org/p\nproductions:\n  - name: Broadway\n    source: https://e.org/b\n',
    )
    expect(showSources(d).map((r) => r.needle)).toEqual(['Ann A', 'Bo B', 'Show X'])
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
  it('reports a qid missing from the index without fetching', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'check-missing-'))
    writeFileSync(join(dir, 'Q9.yaml'), 'sentences:\n  - source: https://e.org/ok\n')
    const v = await checkSources(personSources(dir, {}), fetchPage)
    expect(v.map((x) => [x.ok, x.reason])).toEqual([[false, 'qid not in people index']])
  })
  it('skips a 403 from an allow-listed bot-blocking host, fails other 403s', async () => {
    const host = Object.keys(BOT_BLOCKED_HOSTS)[0]
    const blocked = async () => ({ status: 403, body: '' })
    const [skip] = await checkSources([ref(`https://${host}/`)], blocked)
    expect(skip.ok && skip.skipped).toBe(true)
    expect(skip.reason).toMatch(/^skipped \(bot-blocked, .*2026-12-13/)
    const [fail] = await checkSources([ref('https://e.org/other')], blocked)
    expect([fail.ok, fail.reason]).toEqual([false, 'HTTP 403'])
  })
})
