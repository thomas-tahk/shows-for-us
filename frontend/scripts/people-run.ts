import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { buildPeopleIndex, groupPeopleShards, pullPeople, type CreditedShow } from './people-lib.ts'
import type { Fetcher } from './pull-lib.ts'

export interface PeopleRunOptions {
  fetcher: Fetcher
  /** data/shows.json (flagships). */
  dataFile: string
  /** public/catalog (has shows/<shard>.json). */
  catalogDir: string
  outDir: string
  now: () => string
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

/** Pull, then write. Returns the process exit code; writes nothing unless every request succeeded. */
export async function runPeople(o: PeopleRunOptions): Promise<number> {
  const live = o.live ?? true
  try {
    const shows = await loadCreditedShows(o)
    const { people, missing, imageMissing } = await pullPeople(shows, o.fetcher, o.log)
    if (!people.length) throw new Error('no credited people found')
    const shards = groupPeopleShards(people, live)
    await mkdir(o.outDir, { recursive: true })
    for (const [key, shard] of shards) await writeFile(join(o.outDir, `${key}.json`), json(shard))
    for (const f of await readdir(o.outDir)) {
      if (/^\d{3}\.json$/.test(f) && !shards.has(f.slice(0, 3))) await rm(join(o.outDir, f))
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
