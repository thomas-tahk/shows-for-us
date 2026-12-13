// Original-cast names (content/shows/*.yaml `original_cast[].person`) -> Wikidata Q-ids.
// Rule 1: the name is linked from the show's English Wikipedia article: as the name, as the page it redirects to,
//         or as "Name (...)" (a disambiguated title such as "Christopher Jackson (actor)"; its own page is resolved).
// Rule 2: otherwise exactly one Wikidata item has this English label.
// Either way the item must be human (P31 = Q5) with a performer occupation, else the name stays unresolved.
import { cmp, qidOf, sparqlRequest, type Fetcher, type PullRequest } from './pull-lib.ts'

export interface CastEntry {
  slug: string
  /** The name as written in the write-up. */
  name: string
  /** The `role` field: the character(s) played. */
  character: string
}

export interface UnresolvedCast {
  slug: string
  name: string
  reason: string
}

export interface CastResolution {
  /** slug -> name as written -> Q-id. */
  resolved: Record<string, Record<string, string>>
  unresolved: UnresolvedCast[]
}

/** Occupation roots: an item qualifies when one of its P106 values is, or is a subclass (P279*) of, one of these. */
export const PERFORMER_ROOTS = [
  'Q33999', // actor
  'Q177220', // singer
  'Q5716684', // dancer
  'Q713200', // performing artist (reaches stage actor, voice actor, ...)
]
export const HUMAN = 'Q5' // human

export const WIKIPEDIA_BATCH = 50
export const WIKIDATA_NAME_BATCH = 50

const API = 'https://en.wikipedia.org/w/api.php'

// ---- Requests ---------------------------------------------------------------

export function articleLinksRequest(slug: string, title: string): PullRequest {
  return {
    path: `cast/links.${slug}.json`,
    url: `${API}?action=parse&prop=links&redirects=1&format=json&formatversion=2&page=${encodeURIComponent(title)}`,
    accept: 'application/json',
  }
}

/** Page, redirect target and Wikidata item (pageprops) for up to WIKIPEDIA_BATCH titles. */
export function pagePropsRequest(path: string, titles: string[]): PullRequest {
  return {
    path,
    url: `${API}?action=query&prop=pageprops&ppprop=wikibase_item%7Cdisambiguation&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(titles.join('|'))}`,
    accept: 'application/json',
  }
}

const literal = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"@en`
const performerFilter = `?item wdt:P31 wd:${HUMAN} .
  FILTER EXISTS { ?item wdt:P106 ?occ . ?occ wdt:P279* ?root . VALUES ?root { ${PERFORMER_ROOTS.map((q) => `wd:${q}`).join(' ')} } }`

/** Of these items, the human performers. */
export function performerQuery(qids: string[]): string {
  return `SELECT DISTINCT ?item WHERE {
  VALUES ?item { ${qids.map((q) => `wd:${q}`).join(' ')} }
  ${performerFilter}
}`
}

/** Human performers whose English label is exactly one of these names. */
export function nameQuery(names: string[]): string {
  return `SELECT DISTINCT ?name ?item WHERE {
  VALUES ?name { ${names.map(literal).join(' ')} }
  ?item rdfs:label ?name .
  ${performerFilter}
}`
}

// ---- Parsing ----------------------------------------------------------------

const title = (s: string) => s.replace(/_/g, ' ').trim()

/** Titles of the pages an article links to. */
export function parseArticleLinks(res: unknown): Set<string> {
  const links = (res as { parse?: { links?: { title: string }[] } }).parse?.links ?? []
  return new Set(links.map((l) => title(l.title)))
}

export interface PageInfo {
  /** Final title after normalising and following redirects. */
  title: string
  qid: string | null
  disambiguation: boolean
}

interface PagesResponse {
  query?: {
    normalized?: { from: string; to: string }[]
    redirects?: { from: string; to: string }[]
    pages?: { title: string; missing?: boolean; pageprops?: { wikibase_item?: string; disambiguation?: string } }[]
  }
}

/** name -> its page. Names whose page does not exist are absent. */
export function parsePages(res: unknown, names: string[]): Map<string, PageInfo> {
  const q = (res as PagesResponse).query ?? {}
  const step = (list: { from: string; to: string }[] | undefined, t: string) => list?.find((x) => x.from === t)?.to ?? t
  const out = new Map<string, PageInfo>()
  for (const name of names) {
    let t = step(q.normalized, name)
    for (let i = 0; i < 5; i++) t = step(q.redirects, t)
    const page = q.pages?.find((p) => p.title === t)
    if (!page || page.missing) continue
    out.set(name, {
      title: title(page.title),
      qid: page.pageprops?.wikibase_item ?? null,
      disambiguation: page.pageprops?.disambiguation !== undefined,
    })
  }
  return out
}

export function parseItems(res: unknown): Set<string> {
  const rows = (res as { results: { bindings: { item?: { value: string } }[] } }).results.bindings
  return new Set(rows.flatMap((b) => (b.item ? [qidOf(b.item.value)] : [])))
}

/** name -> Q-ids of every matching item. */
export function parseNameMatches(res: unknown): Map<string, Set<string>> {
  const rows = (res as { results: { bindings: { name?: { value: string }; item?: { value: string } }[] } }).results.bindings
  const out = new Map<string, Set<string>>()
  for (const b of rows) {
    if (!b.name || !b.item) continue
    out.set(b.name.value, (out.get(b.name.value) ?? new Set()).add(qidOf(b.item.value)))
  }
  return out
}

// ---- Orchestration ----------------------------------------------------------

const chunks = <T>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n))

async function articleLinks(slugs: string[], enwiki: Record<string, string>, fetcher: Fetcher): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>()
  for (const slug of slugs) {
    const t = enwiki[slug]
    if (!t) throw new Error(`no enwiki title for ${slug} in flagships.json`)
    out.set(slug, parseArticleLinks(await fetcher(articleLinksRequest(slug, t))))
  }
  return out
}

const withoutQualifier = (t: string) => t.replace(/\s*\([^)]*\)$/, '')

/** The article's links of the form "Name (...)": disambiguated titles for this name. */
function qualifiedLinks(name: string, links: Set<string>): string[] {
  return [...links].filter((l) => l !== name && withoutQualifier(l) === title(name)).sort(cmp)
}

async function pagesByName(names: string[], fetcher: Fetcher): Promise<Map<string, PageInfo>> {
  const out = new Map<string, PageInfo>()
  for (const [i, batch] of chunks(names, WIKIPEDIA_BATCH).entries()) {
    for (const [n, p] of parsePages(await fetcher(pagePropsRequest(`cast/pages.${i}.json`, batch)), batch)) out.set(n, p)
  }
  return out
}

async function verifiedPerformers(qids: string[], fetcher: Fetcher): Promise<Set<string>> {
  const ok = new Set<string>()
  for (const [i, batch] of chunks(qids, 100).entries()) {
    for (const q of parseItems(await fetcher(sparqlRequest(`cast/performers.${i}.json`, performerQuery(batch))))) ok.add(q)
  }
  return ok
}

async function nameMatches(names: string[], fetcher: Fetcher): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>()
  for (const [i, batch] of chunks(names, WIKIDATA_NAME_BATCH).entries()) {
    for (const [n, qs] of parseNameMatches(await fetcher(sparqlRequest(`cast/names.${i}.json`, nameQuery(batch))))) out.set(n, qs)
  }
  return out
}

/** Pages of the article's links that stand for this name: the exact link first, else the qualified "Name (...)" links. */
function linkedPages(e: CastEntry, links: Set<string>, pages: Map<string, PageInfo>): PageInfo[] {
  const page = pages.get(e.name)
  if (page && (links.has(title(e.name)) || links.has(page.title))) return [page]
  return qualifiedLinks(e.name, links).flatMap((l) => pages.get(l) ?? []).filter((p) => !p.disambiguation)
}

/** Sequential. Any failed request throws. Deterministic: sorted input, sorted output. */
export async function resolveCast(
  entries: CastEntry[],
  enwiki: Record<string, string>,
  fetcher: Fetcher,
  log: (msg: string) => void = () => {},
): Promise<CastResolution> {
  const slugs = [...new Set(entries.map((e) => e.slug))].sort(cmp)
  const names = [...new Set(entries.map((e) => e.name))].sort(cmp)
  const links = await articleLinks(slugs, enwiki, fetcher)
  const qualified = entries.flatMap((e) => qualifiedLinks(e.name, links.get(e.slug)!))
  const pages = await pagesByName([...new Set([...names, ...qualified])].sort(cmp), fetcher)

  // Rule 1: linked from the show's article.
  const linked = new Map<string, string>() // `${slug}\0${name}` -> qid
  const unresolved: UnresolvedCast[] = []
  const pending: CastEntry[] = []
  for (const e of entries) {
    const found = linkedPages(e, links.get(e.slug)!, pages)
    const qids = new Set(found.map((p) => p.qid))
    if (!found.length) pending.push(e)
    else if (qids.size > 1) unresolved.push({ ...e, reason: `linked as several pages: ${[...qids].join(', ')}` })
    else if (found[0].disambiguation || !found[0].qid) unresolved.push({ ...e, reason: 'linked page is a disambiguation page or has no Wikidata item' })
    else linked.set(`${e.slug}\0${e.name}`, found[0].qid)
  }
  const performers = await verifiedPerformers([...new Set(linked.values())].sort(cmp), fetcher)
  log(`cast: ${linked.size} linked from articles, ${pending.length} to match by name`)

  // Rule 2: exactly one item with this label.
  const matches = await nameMatches([...new Set(pending.map((e) => e.name))].sort(cmp), fetcher)
  const resolved: Record<string, Record<string, string>> = {}
  const put = (e: CastEntry, qid: string) => ((resolved[e.slug] ??= {})[e.name] = qid)
  for (const e of entries) {
    const viaLink = linked.get(`${e.slug}\0${e.name}`)
    if (viaLink) {
      if (performers.has(viaLink)) put(e, viaLink)
      else unresolved.push({ ...e, reason: `linked page ${viaLink} is not a human with a performer occupation` })
    } else if (pending.includes(e)) {
      const found = [...(matches.get(e.name) ?? [])].sort(cmp)
      if (found.length === 1) put(e, found[0])
      else if (found.length === 0) unresolved.push({ ...e, reason: 'not linked from the show article; no human performer with this exact English label' })
      else unresolved.push({ ...e, reason: `not linked from the show article; ambiguous label: ${found.join(', ')}` })
    }
  }
  return {
    resolved: Object.fromEntries(Object.entries(resolved).sort(([a], [b]) => cmp(a, b)).map(([s, m]) => [s, Object.fromEntries(Object.entries(m).sort(([a], [b]) => cmp(a, b)))])),
    unresolved: unresolved.map(({ slug, name, reason }) => ({ slug, name, reason })).sort((a, b) => cmp(a.slug, b.slug) || cmp(a.name, b.name)),
  }
}
