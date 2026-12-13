import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { decodeHTML } from 'entities'
import { load } from 'js-yaml'

export interface SourceRef {
  file: string
  url: string
  /** Text the page must contain: the person's name, or the show title. */
  /** null when there is no name to look for (qid missing from the people index). */
  needle: string | null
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

const NAMED_LISTS = { creators: 'name', original_cast: 'person' } as const

/** Creators and original cast are checked against the person's name; everything else against the show title. */
export function showSources(dir: string): SourceRef[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml'))
    .flatMap((f) => {
      const doc = load(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown> & { title: string }
      const file = `shows/${f}`
      return Object.entries(doc).flatMap(([key, value]) => {
        const nameKey = NAMED_LISTS[key as keyof typeof NAMED_LISTS]
        if (!nameKey || !Array.isArray(value)) return urlsIn(value).map((url) => ({ file, url, needle: doc.title }))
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
      return urlsIn(load(readFileSync(join(dir, f), 'utf8'))).map((url) => ({ file: `people/${f}`, url, needle: name }))
    })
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
    else out.push({ ref, ok: true, reason: 'ok' })
  }
  return out
}
