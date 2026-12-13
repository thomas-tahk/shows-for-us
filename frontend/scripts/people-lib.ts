import { cmp, commonsFileName, parseImage, qidOf, sparqlRequest, type Fetcher } from './pull-lib.ts'
import { shardOf } from '../src/data/catalogShow.ts'
import type { CreditRole, PeopleIndex, PeopleShard, Person, PersonCredit } from '../src/data/person.ts'
import type { ShowImage } from '../src/data/show.ts'

/** A credited person as the shows name them. */
export interface CreditedShow {
  slug: string
  composers: { name: string; qid: string }[]
  lyricists: { name: string; qid: string }[]
  librettists: { name: string; qid: string }[]
  /** Original cast resolved to Q-ids (flagships only; see cast-lib.ts). */
  cast?: { name: string; qid: string; character: string }[]
}

export const WIKIDATA_BATCH = 100
export const COMMONS_BATCH = 40
const ROLES: [keyof Pick<CreditedShow, 'composers' | 'lyricists' | 'librettists'>, CreditRole][] = [
  ['composers', 'composer'],
  ['lyricists', 'lyricist'],
  ['librettists', 'librettist'],
]

export interface Collected {
  /** First name seen per qid (fallback when Wikidata has no label). */
  names: Map<string, string>
  credits: Map<string, PersonCredit[]>
}

/** Reverse credits per qid, de-duplicated and sorted by slug, role, character. */
export function collectCredits(shows: CreditedShow[]): Collected {
  const names = new Map<string, string>()
  const credits = new Map<string, PersonCredit[]>()
  const add = (qid: string, name: string, credit: PersonCredit) => {
    if (!names.has(qid)) names.set(qid, name)
    const list = credits.get(qid) ?? []
    if (!list.some((c) => c.slug === credit.slug && c.role === credit.role && c.character === credit.character)) list.push(credit)
    credits.set(qid, list)
  }
  for (const show of shows) {
    for (const [field, role] of ROLES) for (const p of show[field]) add(p.qid, p.name, { slug: show.slug, role })
    for (const c of show.cast ?? []) add(c.qid, c.name, { slug: show.slug, role: 'cast', character: c.character })
  }
  for (const list of credits.values()) {
    list.sort((a, b) => cmp(a.slug, b.slug) || cmp(a.role, b.role) || cmp(a.character ?? '', b.character ?? ''))
  }
  return { names, credits }
}

// ---- Requests ---------------------------------------------------------------

/**
 * One batched query per WIKIDATA_BATCH people: English label, description, P18 and the English Wikipedia
 * title (via sitelink). An item with several P18 / sitelink rows yields several rows; parse picks one.
 */
export function peopleQuery(qids: string[]): string {
  return `SELECT ?item ?itemLabel ?itemDescription ?img ?enwiki WHERE {
  VALUES ?item { ${qids.map((q) => `wd:${q}`).join(' ')} }
  OPTIONAL { ?item wdt:P18 ?img }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?enwiki }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
}`
}

export function commonsRequest(path: string, files: string[]) {
  const titles = files.map((f) => `File:${f}`).join('|')
  return {
    path,
    url: `https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url%7Cextmetadata&format=json&formatversion=2&titles=${encodeURIComponent(titles)}`,
    accept: 'application/json',
  }
}

// ---- Parsing ----------------------------------------------------------------

export interface WikidataPerson {
  label: string | null
  description: string | null
  enwiki: string | null
  /** Commons file name, or null. */
  file: string | null
}

interface Term {
  value: string
}
type Binding = Record<string, Term | undefined>

/** qid -> facts. Q-ids Wikidata returned no row for are absent. Several images/titles: the lexically first. */
export function parsePeople(res: unknown): Map<string, WikidataPerson> {
  const bindings = (res as { results: { bindings: Binding[] } }).results.bindings
  const out = new Map<string, WikidataPerson>()
  for (const b of [...bindings].sort((x, y) => cmp(x.img?.value ?? '~', y.img?.value ?? '~'))) {
    if (!b.item) continue
    const qid = qidOf(b.item.value)
    const label = b.itemLabel?.value
    const prev = out.get(qid)
    out.set(qid, {
      // The label service answers the bare Q-id when there is no label: treat that as none.
      label: prev?.label ?? (label && label !== qid ? label : null),
      description: prev?.description ?? b.itemDescription?.value ?? null,
      enwiki: prev?.enwiki ?? (b.enwiki ? b.enwiki.value : null),
      file: prev?.file ?? (b.img ? commonsFileName(b.img.value) : null),
    })
  }
  return out
}

/** file name -> image, from a batched imageinfo response. Files Commons has no record of are absent. */
export function parseImages(res: unknown, files: string[]): Map<string, ShowImage> {
  const pages = (res as { query?: { pages?: { title?: string }[] } }).query?.pages ?? []
  const out = new Map<string, ShowImage>()
  const norm = (s: string) => s.replace(/_/g, ' ').toLowerCase()
  for (const file of files) {
    const page = pages.find((p) => p.title && norm(p.title) === norm(`File:${file}`))
    const image = page && parseImage(file, { query: { pages: [page] } })
    if (image) out.set(file, image)
  }
  return out
}

// ---- Orchestration ----------------------------------------------------------

const chunks = <T>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n))

export interface PeopleResult {
  people: Person[]
  /** Q-ids with no Wikidata entity. */
  missing: string[]
  /** Q-ids with a P18 whose Commons file has no record. */
  imageMissing: string[]
}

const wikipediaUrl = (title: string) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`

/** Sequential on purpose. Any failed request throws: the caller writes nothing. */
export async function pullPeople(
  shows: CreditedShow[],
  fetcher: Fetcher,
  log: (msg: string) => void = () => {},
): Promise<PeopleResult> {
  const { names, credits } = collectCredits(shows)
  const qids = [...credits.keys()].sort(cmp)
  const facts = new Map<string, WikidataPerson>()
  for (const [i, batch] of chunks(qids, WIKIDATA_BATCH).entries()) {
    const res = await fetcher(sparqlRequest(`people/wikidata.${i}.json`, peopleQuery(batch)))
    for (const [q, f] of parsePeople(res)) facts.set(q, f)
    log(`wikidata batch ${i + 1}: ${batch.length} people`)
  }
  const files = [...new Set([...facts.values()].flatMap((f) => (f.file ? [f.file] : [])))].sort(cmp)
  const images = new Map<string, ShowImage>()
  for (const [i, batch] of chunks(files, COMMONS_BATCH).entries()) {
    for (const [f, img] of parseImages(await fetcher(commonsRequest(`people/commons.${i}.json`, batch)), batch)) images.set(f, img)
    log(`commons batch ${i + 1}: ${batch.length} files`)
  }
  const people = qids.map((qid): Person => {
    const f = facts.get(qid)
    return {
      qid,
      name: f?.label ?? names.get(qid) ?? qid,
      enwiki: f?.enwiki ?? null,
      description: f?.description ?? null,
      image: f?.file ? (images.get(f.file) ?? null) : null,
      wikidata_url: `https://www.wikidata.org/wiki/${qid}`,
      wikipedia_url: f?.enwiki ? wikipediaUrl(f.enwiki) : null,
      has_entity: !!f,
      credits: credits.get(qid) ?? [],
    }
  })
  return {
    people,
    missing: people.filter((p) => !p.has_entity).map((p) => p.qid),
    imageMissing: people.filter((p) => facts.get(p.qid)?.file && !p.image).map((p) => p.qid),
  }
}

export function groupPeopleShards(people: Person[], live: boolean): Map<string, PeopleShard> {
  const shards = new Map<string, PeopleShard>()
  for (const p of people) {
    const key = shardOf(p.qid)
    const shard = shards.get(key) ?? { live, people: {} }
    shard.people[p.qid] = p
    shards.set(key, shard)
  }
  return shards
}

export function buildPeopleIndex(people: Person[], meta: { generated_at: string; live: boolean; missing: string[] }): PeopleIndex {
  return {
    meta: { ...meta, count: people.length },
    people: Object.fromEntries(people.map((p) => [p.qid, { name: p.name }])),
  }
}
