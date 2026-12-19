// M3 data contract: one record per person credited on any show, written by
// `npm run pull:people` and read by the site at runtime. Like the catalogue it
// lives in public/ and is fetched:
//   /people/index.json          PeopleIndex  (qid -> name; every person)
//   /people/<shard>.json        PeopleShard  (full records, grouped by shardOf(qid))
// Identity is the Wikidata Q-id. The enwiki title is a display/link detail only:
// Wikipedia renames must never break a person.
import { shardOf } from './catalogShow'
import type { ShowImage } from './show'

export type CreditRole = 'composer' | 'lyricist' | 'librettist' | 'cast'

export interface PersonCredit {
  /** Slug of a catalogue show or a flagship show. */
  slug: string
  role: CreditRole
  /** Role `cast` only: the character(s) played, as written in the show's write-up. */
  character?: string
}

export interface Person {
  qid: string
  /** Wikidata English label; the credit's name when Wikidata has no entity or no label. */
  name: string
  /** English Wikipedia article title (may go stale on a rename; never an identity). Null if none. */
  enwiki: string | null
  /** Short Wikidata description (CC0), e.g. "American composer". Null if none. */
  description: string | null
  /** Wikidata P18 with the Commons file's own license and author. Null if none. */
  image: ShowImage | null
  wikidata_url: string
  wikipedia_url: string | null
  /** False when Wikidata returned nothing for this Q-id (deleted or merged). */
  has_entity: boolean
  /** Reverse credits, sorted by slug then role. */
  credits: PersonCredit[]
}

export interface PeopleMeta {
  generated_at: string
  live: boolean
  count: number
  /** Q-ids Wikidata returned no entity for. */
  missing: string[]
}

export interface PeopleIndex {
  meta: PeopleMeta
  people: Record<string, { name: string }>
}

export interface PeopleShard {
  live: boolean
  people: Record<string, Person>
}

export const PEOPLE_INDEX_URL = '/people/index.json'
export const personShardUrl = (qid: string) => `/people/${shardOf(qid)}.json`

/** The person for a Q-id, or null when there is none (404, or the host's SPA fallback). */
export async function fetchPerson(qid: string, signal?: AbortSignal): Promise<Person | null> {
  const res = await fetch(personShardUrl(qid), { signal })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`people shard ${res.status}`)
  if (res.headers.get('content-type')?.includes('text/html')) return null
  const shard = (await res.json()) as Partial<PeopleShard>
  const people = shard.people ?? {}
  return Object.hasOwn(people, qid) ? people[qid] : null
}
