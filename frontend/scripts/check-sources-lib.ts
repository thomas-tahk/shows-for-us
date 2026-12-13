import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { decodeHTML } from 'entities'
import { load } from 'js-yaml'

export interface SourceRef {
  file: string
  url: string
  /** Curated prose to compare with the page (person sentence or show history chapter). */
  texts?: CuratedText[]
  /** Text the page must contain: the person's name, or the show title. */
  /** null when there is no name to look for (qid missing from the people index). */
  needle: string | null
}

export interface CuratedText {
  /** Chapter name, for reports. */
  label?: string
  text: string
}

/** Lowercase, drop diacritics and punctuation, collapse whitespace. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function visibleText(html: string): string {
  const body = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')
  return decodeHTML(body)
}

/** A leading "The" is optional: official sites often write "Phantom of the Opera". */
export function pageContains(html: string, needle: string): boolean {
  const n = normalize(needle).replace(/^the (?=\S)/, '')
  return n !== '' && ` ${normalize(visibleText(html))} `.includes(` ${n} `)
}

const urlsIn = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.flatMap(urlsIn)
  if (typeof v !== 'object' || v === null) return []
  return Object.entries(v).flatMap(([k, x]) => (k === 'source' && typeof x === 'string' ? [x] : urlsIn(x)))
}

/** Curated prose attached to a source: people `sentences`, show `history` chapters. */
function textsBySource(doc: unknown): Map<string, CuratedText[]> {
  const out = new Map<string, CuratedText[]>()
  const d = (doc ?? {}) as Record<string, unknown>
  for (const key of ['sentences', 'history']) {
    const items = Array.isArray(d[key]) ? (d[key] as Record<string, unknown>[]) : []
    for (const it of items) {
      if (typeof it?.text !== 'string' || typeof it.source !== 'string') continue
      const list = out.get(it.source) ?? []
      list.push(typeof it.chapter === 'string' ? { text: it.text, label: it.chapter } : { text: it.text })
      out.set(it.source, list)
    }
  }
  return out
}

const NAMED_LISTS = { creators: 'name', original_cast: 'person' } as const

/** Creators and original cast are checked against the person's name; everything else against the show title. */
export function showSources(dir: string): SourceRef[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml'))
    .flatMap((f) => {
      const doc = load(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown> & { title: string }
      const file = `shows/${f}`
      const texts = textsBySource(doc)
      return Object.entries(doc).flatMap(([key, value]) => {
        const nameKey = NAMED_LISTS[key as keyof typeof NAMED_LISTS]
        if (!nameKey || !Array.isArray(value)) return urlsIn(value).map((url) => ({ file, url, needle: doc.title, texts: texts.get(url) }))
        return value.flatMap((item: Record<string, unknown>) =>
          urlsIn(item).map((url) => ({ file, url, needle: String(item[nameKey]) })),
        )
      })
    })
}

export function personSources(dir: string, names: Record<string, string>): SourceRef[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml'))
    .flatMap((f) => {
      const qid = f.replace(/\.yaml$/, '')
      const name = names[qid] ?? null
      const doc = load(readFileSync(join(dir, f), 'utf8'))
      const texts = textsBySource(doc)
      return urlsIn(doc).map((url) => ({ file: `people/${f}`, url, needle: name, texts: texts.get(url) }))
    })
}

/** Shared runs of this many normalised words or more count as copying. Chosen from the real data: see content/README.md. */
export const COPY_RUN_WORDS = 7

const CONNECTORS = new Set(['of', 'the', 'for', 'and', 'in', 'a', 'an', 'to', 'on', 'at', 'de', 'von', 'van'])

interface Word {
  w: string
  /** Index of the token this word belongs to once each proper-noun sequence is collapsed to one token. */
  token: number
}

const isCapital = (raw: string) => /^[^\p{L}\p{N}]*[\p{Lu}\p{N}]/u.test(raw)

/**
 * Words with a token id. A name or title ("The Phantom of the Opera", "Tony Award for Best Original Score")
 * is a capitalised sequence, optionally joined by connectors, and counts as one token, so it cannot make a run long.
 */
function wordsOf(text: string): Word[] {
  const raws = text.split(/\s+/).filter((r) => normalize(r) !== '')
  const inName: boolean[] = []
  const out: Word[] = []
  let token = -1
  raws.forEach((raw, i) => {
    const cap = isCapital(raw)
    const nextWord = raws.slice(i + 1).find((r) => !CONNECTORS.has(normalize(r)))
    const bridge = !cap && CONNECTORS.has(normalize(raw)) && inName[i - 1] === true && nextWord !== undefined && isCapital(nextWord)
    inName[i] = cap || bridge
    if (!((cap || bridge) && inName[i - 1])) token++
    for (const w of normalize(raw).split(' ')) out.push({ w, token })
  })
  return out
}

/** Runs of `minWords` or more consecutive words shared with the page that still span `minWords` tokens. */
export function copiedRuns(text: string, pageHtml: string, minWords = COPY_RUN_WORDS): string[] {
  const page = normalize(visibleText(pageHtml)).split(' ')
  const grams = new Set<string>()
  for (let i = 0; i + minWords <= page.length; i++) grams.add(page.slice(i, i + minWords).join(' '))
  const words = wordsOf(text)
  const runs: string[] = []
  let i = 0
  while (i + minWords <= words.length) {
    if (!grams.has(words.slice(i, i + minWords).map((x) => x.w).join(' '))) { i++; continue }
    let end = i + minWords
    while (end < words.length && grams.has(words.slice(end - minWords + 1, end + 1).map((x) => x.w).join(' '))) end++
    const run = words.slice(i, end)
    if (new Set(run.map((x) => x.token)).size >= minWords) runs.push(run.map((x) => x.w).join(' '))
    i = end
  }
  return runs
}

const snippet = (t: string) => t.split(/\s+/).slice(0, 6).join(' ')

function copyFailure(ref: SourceRef, body: string): string | null {
  for (const t of ref.texts ?? []) {
    const runs = copiedRuns(t.text, body)
    if (runs.length > 0) return `copied from page in "${t.label ? t.label + ': ' : ''}${snippet(t.text)}...": "${runs[0]}"`
  }
  return null
}

export interface PageResult {
  status: number
  body: string
}
export type PageFetcher = (url: string) => Promise<PageResult>

export interface Verdict {
  ref: SourceRef
  ok: boolean
  skipped?: boolean
  reason: string
}

/**
 * Hosts that answer 403 to automated clients although the site is live. A 403 from one of these is
 * reported as skipped, not failed. Add a host only after confirming the site exists, and say how.
 */
export const BOT_BLOCKED_HOSTS: Record<string, string> = {
  'www.lionking.com':
    'live per web search 2026-12-13, but WebFetch also got 403 so the page was not opened; owner to open by hand',
}

const botBlockNote = (url: string): string | undefined => {
  try {
    return BOT_BLOCKED_HOSTS[new URL(url).hostname]
  } catch {
    return undefined
  }
}

/** One verdict per distinct (file, url): HTTP 200 after redirects, and the needle is in the page text. */
export async function checkSources(refs: SourceRef[], fetchPage: PageFetcher): Promise<Verdict[]> {
  const cache = new Map<string, PageResult | Error>()
  const out: Verdict[] = []
  const seen = new Set<string>()
  for (const ref of refs) {
    const key = `${ref.file}\n${ref.url}`
    if (seen.has(key)) continue
    seen.add(key)
    if (ref.needle === null) {
      out.push({ ref, ok: false, reason: 'qid not in people index' })
      continue
    }
    if (!cache.has(ref.url)) {
      cache.set(ref.url, await fetchPage(ref.url).catch((e: Error) => e))
    }
    const page = cache.get(ref.url)!
    if (page instanceof Error) out.push({ ref, ok: false, reason: `fetch failed: ${page.message}` })
    else if (page.status === 403 && botBlockNote(ref.url)) {
      out.push({ ref, ok: true, skipped: true, reason: `skipped (bot-blocked, ${botBlockNote(ref.url)})` })
    } else if (page.status !== 200) out.push({ ref, ok: false, reason: `HTTP ${page.status}` })
    else if (!pageContains(page.body, ref.needle)) out.push({ ref, ok: false, reason: `page lacks "${ref.needle}"` })
    else {
      const copied = copyFailure(ref, page.body)
      out.push(copied ? { ref, ok: false, reason: copied } : { ref, ok: true, reason: 'ok' })
    }
  }
  return out
}
