import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BOT_BLOCKED_HOSTS, checkSources, copiedRuns, pageContains, personSources, showSources, type PageFetcher } from '../scripts/check-sources-lib.ts'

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
    expect(personSources(dir, { Q1: 'Ann Example' })).toEqual([{ file: 'people/Q1.yaml', url: 'https://example.org/a', needle: 'Ann Example', texts: [{ text: 'x' }] }])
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

describe('copied runs', () => {
  const page = (s: string) => `<html><body><p>${s}</p><script>var x = "ignored words here";</script></body></html>`
  const wiki = page(
    'Evan Hansen, a high school senior with social anxiety, sees a letter. Tsidii Le Loka was cast as Rafiki in the first Broadway cast of The Lion King. The Phantom of the Opera won the Tony Award for Best Original Score.',
  )
  it('flags a run of seven or more shared words', () => {
    expect(copiedRuns('Evan Hansen, a high school senior with social anxiety, writes to himself.', wiki)).toEqual([
      'evan hansen a high school senior with social anxiety',
    ])
    expect(copiedRuns('She was cast as Rafiki in the first Broadway cast of The Lion King.', wiki)).toHaveLength(1)
  })
  it('lets a long title or name through', () => {
    expect(copiedRuns('It beat The Phantom of the Opera to the Tony Award for Best Original Score.', wiki)).toEqual([])
  })
  it('collapses an award title with "in an" or "in a" to one word', () => {
    const p = page('She earned the Drama Desk Award for Outstanding Performance in an Ensemble Cast.')
    expect(copiedRuns('She earned the Drama Desk Award for Outstanding Performance in an Ensemble Cast.', p)).toEqual([])
    const q = page('He won the Tony Award for Best Actor in a Musical Revival.')
    expect(copiedRuns('He won the Tony Award for Best Actor in a Musical Revival.', q)).toEqual([])
  })
  it('passes a sentence in fresh words', () => {
    expect(copiedRuns('Rafiki was first played on Broadway by Tsidii Le Loka, who also wrote the song.', wiki)).toEqual([])
  })
  it('ignores script text on the page', () => {
    expect(copiedRuns('Some ignored words here again and again in the text.', wiki)).toEqual([])
  })
  it('fails checkSources with file, sentence start and run, fetching each page once', async () => {
    const d = mkdtempSync(join(tmpdir(), 'check-copy-'))
    const u = 'https://example.org/p'
    writeFileSync(join(d, 'Q1.yaml'), `sentences:\n  - text: "Ann Example was cast as Rafiki in the first Broadway cast of The Lion King."\n    source: ${u}\n  - text: "Fresh words only."\n    source: ${u}\n`)
    const refs = personSources(d, { Q1: 'Ann Example' })
    let calls = 0
    const fetchPage: PageFetcher = async () => (calls++, { status: 200, body: page('Ann Example was cast as Rafiki in the first Broadway cast of The Lion King.') })
    const [v] = await checkSources(refs, fetchPage)
    expect(v!.ok).toBe(false)
    expect(v!.reason).toContain('Ann Example was cast as Rafiki')
    expect(v!.reason).toContain('was cast as rafiki in the first broadway cast of the lion king')
    expect(calls).toBe(1)
  })
  it('collects show history chapters with their text', () => {
    const d = mkdtempSync(join(tmpdir(), 'check-hist-'))
    writeFileSync(join(d, 's.yaml'), 'title: S\nhistory:\n  - chapter: One\n    text: hello there\n    source: https://example.org/h\n')
    expect(showSources(d)[0]!.texts).toEqual([{ label: 'One', text: 'hello there' }])
  })
})
