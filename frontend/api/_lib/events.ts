import { isValidSlug, keywordForSlug } from './shows.js'

export interface ShowEvent {
  id: string
  name: string
  date: string
  time: string | null
  url: string
  venue: string | null
  city: string | null
  state: string | null
}

export interface EventsDeps {
  fetch: typeof fetch
  apiKey: string | undefined
  now: () => Date
}

const DISCOVERY_URL = 'https://app.ticketmaster.com/discovery/v2/events.json'
// Ticketmaster terms: no long-term storage of Event Content. Keep caching short.
const CACHE_CONTROL = 'public, max-age=300, s-maxage=900'

function json(body: unknown, status: number, cache = false): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cache ? CACHE_CONTROL : 'no-store',
    },
  })
}

/** Lowercase and strip accents so "Les Misérables" matches "LES MISERABLES". */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[\u2018\u2019]/g, "'").toLowerCase()
}

/** Matcher: title leads the name, optionally after a possessive credit ("Jonathan Larson's "), up to 3 words. */
function titleMatcher(keyword: string): (name: string) => boolean {
  const title = fold(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`^((?:\\S+ ){0,2}\\S+'s )?${title}($|[^a-z0-9])`)
  return name => re.test(fold(name))
}

function isBetter(a: ShowEvent, b: ShowEvent): boolean {
  if (a.name.length !== b.name.length) return a.name.length < b.name.length
  return a.id < b.id
}

/** One event per (date, time, city, state); city-less events are never merged: keep the shortest name, then the lowest id. */
function dedupePerformances(events: ShowEvent[]): ShowEvent[] {
  const best = new Map<string, ShowEvent>()
  for (const e of events) {
    if (!e.city) {
      best.set(`nocity|${e.id}`, e)
      continue
    }
    const key = [e.date, e.time ?? '', fold(e.city), fold(e.state ?? '')].join('|')
    const kept = best.get(key)
    if (!kept || isBetter(e, kept)) best.set(key, e)
  }
  return [...best.values()]
}

interface RawEvent {
  id?: string
  name?: string
  url?: string
  dates?: { start?: { localDate?: string; localTime?: string } }
  _embedded?: {
    venues?: Array<{
      name?: string
      city?: { name?: string }
      state?: { name?: string; stateCode?: string }
    }>
  }
}

export function mapEvents(raw: unknown, keyword: string): ShowEvent[] {
  const list = (raw as { _embedded?: { events?: RawEvent[] } } | null)?._embedded?.events
  if (!Array.isArray(list)) return []
  const matches = titleMatcher(keyword)
  const out: ShowEvent[] = []
  for (const e of list) {
    const date = e.dates?.start?.localDate
    if (!date || !e.id || !e.name || !e.url) continue
    if (!matches(e.name)) continue
    const v = e._embedded?.venues?.[0]
    out.push({
      id: e.id,
      name: e.name,
      date,
      time: e.dates?.start?.localTime ?? null,
      url: e.url,
      venue: v?.name ?? null,
      city: v?.city?.name ?? null,
      state: v?.state?.stateCode ?? v?.state?.name ?? null,
    })
  }
  return dedupePerformances(out).sort(
    (a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''),
  )
}

export async function handleEvents(slug: string | null, deps: EventsDeps): Promise<Response> {
  if (!isValidSlug(slug)) {
    return json({ error: 'Missing or invalid "show" parameter' }, 400)
  }
  const keyword = keywordForSlug(slug)
  if (keyword === undefined) {
    return json({ error: 'Unknown show' }, 404)
  }
  if (!deps.apiKey) {
    return json({ events: [], reason: 'Ticketmaster is not configured (no API key)' }, 200)
  }
  try {
    return json({ events: await fetchShowEvents(keyword, deps, deps.apiKey) }, 200, true)
  } catch (e) {
    if (e instanceof UpstreamError) return json(e.body, 502)
    throw e
  }
}

class UpstreamError extends Error {
  body: Record<string, unknown>
  constructor(body: Record<string, unknown>) {
    super(String(body.error))
    this.body = body
  }
}

/** One Ticketmaster Discovery lookup for a show keyword. Throws UpstreamError on any upstream failure. */
async function fetchShowEvents(keyword: string, deps: EventsDeps, apiKey: string): Promise<ShowEvent[]> {
  const params = new URLSearchParams({
    apikey: apiKey,
    keyword,
    classificationName: 'Theatre',
    countryCode: 'US',
    sort: 'date,asc',
    size: '200',
    startDateTime: deps.now().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  })
  let res: Response
  try {
    res = await deps.fetch(`${DISCOVERY_URL}?${params}`)
  } catch {
    throw new UpstreamError({ error: 'Ticketmaster request failed' })
  }
  if (!res.ok) {
    throw new UpstreamError({ error: 'Ticketmaster returned an error', upstreamStatus: res.status })
  }
  let body: unknown
  try {
    body = await res.json()
  } catch {
    throw new UpstreamError({ error: 'Ticketmaster returned an unreadable response' })
  }
  return mapEvents(body, keyword)
}

export interface BatchDeps extends EventsDeps {
  sleep: (ms: number) => Promise<void>
  /** slug -> events with expiry (ms epoch); defaults to a module-level cache. */
  cache?: Map<string, { events: ShowEvent[]; expires: number }>
}

export interface BatchEvent extends ShowEvent {
  slug: string
}

/** Ticketmaster allows 5 requests/second; start at most one lookup per 200 ms. */
export const THROTTLE_MS = 200
export const BATCH_CACHE_MS = 15 * 60 * 1000
export const MAX_BATCH_SLUGS = 20
const batchCache: NonNullable<BatchDeps['cache']> = new Map()

function sortSoonest(a: BatchEvent, b: BatchEvent): number {
  return a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.slug.localeCompare(b.slug)
}

/** Unknown slugs and failed lookups are dropped (failed ones listed in `failed`); the rest come back soonest-first. */
export async function handleBatchEvents(slugsParam: string | null, deps: BatchDeps): Promise<Response> {
  const slugs = [...new Set((slugsParam ?? '').split(',').map(s => s.trim()).filter(Boolean))]
  if (slugs.length === 0 || slugs.length > MAX_BATCH_SLUGS || !slugs.every(isValidSlug)) {
    return json({ error: `"slugs" must be 1-${MAX_BATCH_SLUGS} comma-separated valid slugs` }, 400)
  }
  const known = slugs.filter(s => keywordForSlug(s) !== undefined)
  if (!deps.apiKey) {
    return json({ events: [], failed: [], reason: 'Ticketmaster is not configured (no API key)' }, 200)
  }
  const cache = deps.cache ?? batchCache
  const apiKey = deps.apiKey
  const events: BatchEvent[] = []
  const failed: string[] = []
  const pending: Promise<void>[] = []
  let launched = 0
  for (const slug of known) {
    const hit = cache.get(slug)
    if (hit && hit.expires > deps.now().getTime()) {
      events.push(...hit.events.map(e => ({ slug, ...e })))
      continue
    }
    if (launched++ > 0) await deps.sleep(THROTTLE_MS)
    pending.push(
      fetchShowEvents(keywordForSlug(slug) as string, deps, apiKey).then(
        found => {
          cache.set(slug, { events: found, expires: deps.now().getTime() + BATCH_CACHE_MS })
          events.push(...found.map(e => ({ slug, ...e })))
        },
        () => void failed.push(slug),
      ),
    )
  }
  await Promise.all(pending)
  events.sort(sortSoonest)
  return json({ events, failed: failed.sort() }, 200, true)
}
