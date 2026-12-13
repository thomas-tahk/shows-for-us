import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { load } from 'js-yaml'
import { resolveCast, type CastEntry, type CastResolution } from './cast-lib.ts'
import { buildPeopleIndex, groupPeopleShards, pullPeople, type CreditedShow } from './people-lib.ts'
import type { Fetcher } from './pull-lib.ts'

/** Where the original casts come from and where the resolution goes. Omit to skip cast. */
export interface CastOptions {
  /** true: re-resolve live and rewrite the two output files. false: read qidsFile as committed, no cast requests. */
  resolve: boolean
  /** content/shows (<slug>.yaml with original_cast). */
  contentDir: string
  /** data/flagships.json (slug -> enwiki title). */
  flagshipsFile: string
  /** Output: { slug: { name as written: qid } }. */
  qidsFile: string
  /** Output: [{ slug, name, reason }]. */
  unresolvedFile: string
}

export interface PeopleRunOptions {
  fetcher: Fetcher
  /** data/shows.json (flagships). */
  dataFile: string
  /** public/catalog (has shows/<shard>.json). */
  catalogDir: string
  outDir: string
  now: () => string
  cast?: CastOptions
  log: (msg: string) => void
  /** False for fixture runs: shards say the data is sample data. */
  live?: boolean
}

const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n'
const readJson = async <T>(path: string) => JSON.parse(await readFile(path, 'utf8')) as T

/** Every show the site has a page for: flagships plus the whole catalogue. */
export async function loadCreditedShows(o: Pick<PeopleRunOptions, 'dataFile' | 'catalogDir'>): Promise<CreditedShow[]> {
  const shows = (await readJson<{ shows: CreditedShow[] }>(o.dataFile)).shows
  const shardDir = join(o.catalogDir, 'shows')
  for (const f of (await readdir(shardDir)).sort()) {
    if (f.endsWith('.json')) shows.push(...Object.values((await readJson<{ shows: Record<string, CreditedShow> }>(join(shardDir, f))).shows))
  }
  return shows
}

/** Every original_cast entry of every write-up, in slug order. */
export async function loadCastEntries(contentDir: string): Promise<CastEntry[]> {
  const out: CastEntry[] = []
  for (const f of (await readdir(contentDir)).sort()) {
    if (!f.endsWith('.yaml')) continue
    const doc = load(await readFile(join(contentDir, f), 'utf8')) as { slug: string; original_cast?: { person: string; role: string }[] }
    for (const c of doc.original_cast ?? []) out.push({ slug: doc.slug, name: c.person, character: c.role })
  }
  return out
}

/** The committed data/cast-qids.json, applied to the shows. Nothing is requested and nothing is rewritten. */
async function readCommittedCast(cast: CastOptions, shows: CreditedShow[], log: (msg: string) => void): Promise<null> {
  const resolved = await readJson<Record<string, Record<string, string>>>(cast.qidsFile)
  attachCast(shows, await loadCastEntries(cast.contentDir), resolved)
  log(`cast: using committed ${cast.qidsFile} (not re-resolved)`)
  return null
}

function attachCast(shows: CreditedShow[], entries: CastEntry[], resolved: Record<string, Record<string, string>>): void {
  for (const show of shows) {
    show.cast = entries.flatMap((e) => {
      const qid = e.slug === show.slug ? resolved[e.slug]?.[e.name] : undefined
      return qid ? [{ name: e.name, qid, character: e.character }] : []
    })
  }
}

async function resolveCastFor(o: PeopleRunOptions, shows: CreditedShow[]): Promise<CastResolution | null> {
  if (!o.cast) return null
  if (!o.cast.resolve) return readCommittedCast(o.cast, shows, o.log)
  const flagships = await readJson<{ slug: string; enwiki: string }[]>(o.cast.flagshipsFile)
  const enwiki = Object.fromEntries(flagships.map((f) => [f.slug, f.enwiki]))
  const entries = await loadCastEntries(o.cast.contentDir)
  const result = await resolveCast(entries, enwiki, o.fetcher, o.log)
  attachCast(shows, entries, result.resolved)
  o.log(`cast: ${entries.length} names, ${entries.length - result.unresolved.length} resolved, ${result.unresolved.length} unresolved`)
  return result
}

/** Pull, then write. Returns the process exit code; writes nothing unless every request succeeded. */
export async function runPeople(o: PeopleRunOptions): Promise<number> {
  const live = o.live ?? true
  try {
    const shows = await loadCreditedShows(o)
    const cast = await resolveCastFor(o, shows)
    const { people, missing, imageMissing } = await pullPeople(shows, o.fetcher, o.log)
    if (!people.length) throw new Error('no credited people found')
    const shards = groupPeopleShards(people, live)
    await mkdir(o.outDir, { recursive: true })
    for (const [key, shard] of shards) await writeFile(join(o.outDir, `${key}.json`), json(shard))
    for (const f of await readdir(o.outDir)) {
      if (/^\d{3}\.json$/.test(f) && !shards.has(f.slice(0, 3))) await rm(join(o.outDir, f))
    }
    if (cast && o.cast) {
      await writeFile(o.cast.qidsFile, json(cast.resolved))
      await writeFile(o.cast.unresolvedFile, json(cast.unresolved))
    }
    await writeFile(join(o.outDir, 'index.json'), json(buildPeopleIndex(people, { generated_at: o.now(), live, missing })))
    o.log(`wrote ${o.outDir}: ${people.length} people in ${shards.size} shards`)
    o.log(`no Wikidata entity: ${missing.length}${missing.length ? ` (${missing.join(', ')})` : ''}`)
    o.log(`P18 file without Commons record: ${imageMissing.length}${imageMissing.length ? ` (${imageMissing.join(', ')})` : ''}`)
    return 0
  } catch (e) {
    o.log(`FAILED: ${(e as Error).message}; nothing written`)
    return 1
  }
}
