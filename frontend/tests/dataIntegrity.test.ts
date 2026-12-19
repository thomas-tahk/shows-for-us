// Real generated data (public/catalog, public/people) plus content/**. Fails on any
// credit, link, known-for entry or curated reference that points at a show or person that is not there.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { shardOf } from '../src/data/catalogShow'
import { load } from 'js-yaml'
import { knownFor } from '../src/data/personSummary'
import type { CatalogIndex, CatalogShard, CatalogShow } from '../src/data/catalogShow'
import type { PeopleIndex, PeopleShard, Person } from '../src/data/person'

const root = join(__dirname, '..')
const readJson = <T>(p: string) => JSON.parse(readFileSync(join(root, p), 'utf8')) as T
const shardFiles = (dir: string) => readdirSync(join(root, dir)).filter(f => /^\d{3}\.json$/.test(f)).sort()

interface CreatorRef { name: string; qid: string }
interface FlagshipShow { slug: string; composers: CreatorRef[]; lyricists: CreatorRef[]; librettists: CreatorRef[] }

const catalogIndex = readJson<CatalogIndex>('public/catalog/index.json')
const catalogShows = new Map<string, { file: string; show: CatalogShow }>()
for (const f of shardFiles('public/catalog/shows')) {
  const shard = readJson<CatalogShard>(`public/catalog/shows/${f}`)
  for (const [key, show] of Object.entries(shard.shows)) catalogShows.set(key, { file: f, show })
}
const flagshipShows = readJson<{ shows: FlagshipShow[] }>('data/shows.json').shows
const flagshipSlugs = new Set(flagshipShows.map(s => s.slug))
const peopleIndex = readJson<PeopleIndex>('public/people/index.json')
const people = new Map<string, { file: string; person: Person }>()
for (const f of shardFiles('public/people')) {
  for (const [key, person] of Object.entries(readJson<PeopleShard>(`public/people/${f}`).people)) people.set(key, { file: f, person })
}
const showExists = (slug: string) => flagshipSlugs.has(slug) || catalogShows.has(slug)
const bySlug = (slug: string): FlagshipShow | CatalogShow | undefined =>
  flagshipShows.find(s => s.slug === slug) ?? catalogShows.get(slug)?.show
const ROLES = ['composers', 'lyricists', 'librettists'] as const

const contentFiles = (dir: string) => readdirSync(join(root, dir)).filter(f => f.endsWith('.yaml')).sort()

describe('data integrity (real generated files)', () => {
  it('catalogue index and shards agree', () => {
    const indexSlugs = new Set(catalogIndex.shows.map(s => s.slug))
    const missingShow = catalogIndex.shows.filter(s => !catalogShows.has(s.slug)).map(s => s.slug)
    const notInIndex = [...catalogShows.keys()].filter(s => !indexSlugs.has(s))
    expect({ missingShow, notInIndex }).toEqual({ missingShow: [], notInIndex: [] })
  })

  it('every catalogue show key matches its slug and sits in its own shard', () => {
    const bad = [...catalogShows].filter(([k, v]) => v.show.slug !== k || `${shardOf(k)}.json` !== v.file).map(([k, v]) => `${k} in ${v.file}`)
    expect(bad).toEqual([])
  })

  it('every person sits in its own shard', () => {
    const bad = [...people].filter(([q, v]) => v.person.qid !== q || `${shardOf(q)}.json` !== v.file).map(([q, v]) => `${q} in ${v.file}`)
    expect(bad).toEqual([])
  })

  it('people index and shards agree', () => {
    const missingPerson = Object.keys(peopleIndex.people).filter(q => !people.has(q))
    const notInIndex = [...people.keys()].filter(q => !(q in peopleIndex.people))
    expect({ missingPerson, notInIndex }).toEqual({ missingPerson: [], notInIndex: [] })
  })

  it('every person credit points at a show that exists', () => {
    const bad = [...people.values()].flatMap(({ person }) =>
      person.credits.filter(c => !showExists(c.slug)).map(c => `${person.qid} -> ${c.slug} (${c.role})`))
    expect(bad).toEqual([])
  })

  it('every creator credited on a show has a person record', () => {
    const bad = [...flagshipShows, ...[...catalogShows.values()].map(v => v.show)].flatMap(show =>
      ROLES.flatMap(r => show[r].filter(c => !people.has(c.qid)).map(c => `${show.slug} ${r}: ${c.name} ${c.qid}`)))
    expect(bad).toEqual([])
  })

  it('every non-cast person credit is backed by the show listing that person in that role', () => {
    const roleKey = { composer: 'composers', lyricist: 'lyricists', librettist: 'librettists' } as const
    const bad = [...people.values()].flatMap(({ person }) =>
      person.credits.filter(c => c.role !== 'cast').filter(c => !bySlug(c.slug)?.[roleKey[c.role as keyof typeof roleKey]].some(x => x.qid === person.qid))
        .map(c => `${person.qid} ${c.role} on ${c.slug}`))
    expect(bad).toEqual([])
  })

  it('every known-for entry (catalogue creator names) resolves to a catalogue show', () => {
    const names = new Set(catalogIndex.shows.flatMap(s => s.creators))
    const bad = [...names].flatMap(n => knownFor(catalogIndex.shows, n, 1000).filter(k => !catalogShows.has(k.slug)).map(k => `${n} -> ${k.slug}`))
    expect(bad).toEqual([])
  })

  it('every catalogue index creator name is a person we hold under that name', () => {
    const held = new Set([...people.values()].map(v => v.person.name))
    const bad = [...new Set(catalogIndex.shows.flatMap(s => s.creators))].filter(n => !held.has(n))
    expect(bad).toEqual([])
  })
})

describe('curated content references', () => {
  it('every content/shows file declares the slug of a flagship (loadWriteups keys on the slug field)', () => {
    const bad = contentFiles('content/shows').filter(f => {
      const doc = load(readFileSync(join(root, 'content/shows', f), 'utf8')) as { slug?: string }
      return !doc.slug || !flagshipSlugs.has(doc.slug)
    })
    expect(bad).toEqual([])
  })

  it('every content/people file names a person in the index', () => {
    const bad = contentFiles('content/people').filter(f => !(f.replace(/\.yaml$/, '') in peopleIndex.people))
    expect(bad).toEqual([])
  })

  it('every resolved original-cast qid is a person with a credit on that show', () => {
    const cast = readJson<Record<string, Record<string, string>>>('data/cast-qids.json')
    const bad = Object.entries(cast).flatMap(([slug, names]) =>
      Object.entries(names).flatMap(([name, qid]) => {
        const p = people.get(qid)?.person
        if (!showExists(slug)) return [`${slug}: show missing`]
        if (!p) return [`${slug} ${name}: ${qid} not a person`]
        return p.credits.some(c => c.slug === slug && c.role === 'cast') ? [] : [`${slug} ${name}: ${qid} has no cast credit`]
      }))
    expect(bad).toEqual([])
  })
})
