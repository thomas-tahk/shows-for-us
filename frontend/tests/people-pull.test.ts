import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { load } from 'js-yaml'
import { afterAll, describe, expect, it } from 'vitest'
import { shardOf } from '../src/data/catalogShow.ts'
import type { PeopleIndex, PeopleShard, Person } from '../src/data/person.ts'
import { offlineFetcher } from '../scripts/fetchers.ts'
import { collectCredits, commonsRequest, parseImages, parsePeople, peopleQuery, pullPeople, type CreditedShow } from '../scripts/people-lib.ts'
import { loadCastEntries, loadCreditedShows, runPeople } from '../scripts/people-run.ts'

const p = (name: string, qid: string) => ({ name, qid })
// Q1646482 Lin-Manuel Miranda, Q7271638 Quiara Alegría Hudes, Q152505 Leonard Bernstein: each label checked in the recorded Wikidata response.
const HEIGHTS: CreditedShow = {
  slug: 'in-the-heights',
  composers: [p('Lin-Manuel Miranda', 'Q1646482')],
  lyricists: [p('Lin-Manuel Miranda', 'Q1646482')],
  librettists: [p('Quiara Alegría Hudes', 'Q7271638')],
}
const CANDIDE: CreditedShow = { slug: 'candide', composers: [p('Leonard Bernstein', 'Q152505')], lyricists: [], librettists: [] }
const fixtures = offlineFetcher('fixtures')
const tmp = mkdtempSync(join(tmpdir(), 'people-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

describe('collectCredits', () => {
  it('gives one reverse credit per show and role, sorted, with no duplicates', () => {
    const { credits, names } = collectCredits([HEIGHTS, CANDIDE, HEIGHTS])
    expect(credits.get('Q1646482')).toEqual([
      { slug: 'in-the-heights', role: 'composer' },
      { slug: 'in-the-heights', role: 'lyricist' },
    ])
    expect(credits.get('Q152505')).toEqual([{ slug: 'candide', role: 'composer' }])
    expect(names.get('Q7271638')).toBe('Quiara Alegría Hudes')
  })
})

describe('parsePeople', () => {
  const row = (item: string, extra: Record<string, string>) =>
    Object.fromEntries([['item', { value: `http://www.wikidata.org/entity/${item}` }], ...Object.entries(extra).map(([k, v]) => [k, { value: v }])])
  const res = (...bindings: object[]) => ({ results: { bindings } })

  it('merges several image rows into one deterministic person', () => {
    const a = row('Q1', { itemLabel: 'A', img: 'http://commons.wikimedia.org/wiki/Special:FilePath/B_pic.jpg' })
    const b = row('Q1', { itemLabel: 'A', img: 'http://commons.wikimedia.org/wiki/Special:FilePath/A_pic.jpg' })
    const forward = parsePeople(res(a, b)).get('Q1')
    expect(forward?.file).toBe('A pic.jpg')
    expect(parsePeople(res(b, a)).get('Q1')).toEqual(forward)
  })

  it('treats a bare Q-id label as no label, and keeps description and enwiki', () => {
    const got = parsePeople(res(row('Q2', { itemLabel: 'Q2', itemDescription: 'composer', enwiki: 'Some Name' }))).get('Q2')
    expect(got).toEqual({ label: null, description: 'composer', enwiki: 'Some Name', file: null })
  })

  it('has no entry for a Q-id Wikidata returned nothing for', () => {
    expect(parsePeople(res()).size).toBe(0)
  })
})

describe('requests', () => {
  it('batches Q-ids into one VALUES clause', () => {
    const q = peopleQuery(['Q1', 'Q2'])
    expect(q).toContain('VALUES ?item { wd:Q1 wd:Q2 }')
    expect(q).toContain('wdt:P18')
  })

  it('asks Commons for several files in one request', () => {
    const r = commonsRequest('people/commons.0.json', ['A b.jpg', 'C.png'])
    expect(decodeURIComponent(r.url)).toContain('titles=File:A b.jpg|File:C.png')
  })
})

describe('parseImages', () => {
  const recorded = JSON.parse(readFileSync('fixtures/people/commons.0.json', 'utf8'))
  it('matches pages to file names and keeps each file own license and author', () => {
    const file = 'Lin-Manuel Miranda & James McAvoy (48383681926) (cropped).jpg'
    const img = parseImages(recorded, [file]).get(file)
    expect(img).toMatchObject({ commons_file: file, license: 'CC BY-SA 2.0', author: 'Gage Skidmore from Peoria, AZ, United States of America' })
    expect(img?.source_url).toContain('commons.wikimedia.org/wiki/File:')
  })

  it('leaves out a file Commons has no record of', () => {
    const res = { query: { pages: [{ title: 'File:Gone.jpg', missing: true }] } }
    expect(parseImages(res, ['Gone.jpg']).size).toBe(0)
  })
})

describe('pullPeople (recorded fixtures)', () => {
  it('builds a person per credited qid with description, photo and reverse credits', async () => {
    const { people, missing, imageMissing } = await pullPeople([HEIGHTS, CANDIDE], fixtures)
    expect(people.map((x) => x.qid)).toEqual(['Q152505', 'Q1646482', 'Q7271638'])
    const lin = people.find((x) => x.qid === 'Q1646482') as Person
    expect(lin).toMatchObject({ name: 'Lin-Manuel Miranda', enwiki: 'Lin-Manuel Miranda', has_entity: true })
    expect(lin.description).toMatch(/composer/)
    expect(lin.image?.license).toBe('CC BY-SA 2.0')
    expect(lin.wikidata_url).toBe('https://www.wikidata.org/wiki/Q1646482')
    expect(lin.credits).toHaveLength(2)
    expect(missing).toEqual([])
    expect(imageMissing).toEqual([])
  })

  it('keeps a person Wikidata knows nothing about, named from the credit, and reports the qid', async () => {
    const shows = [{ ...HEIGHTS, composers: [...HEIGHTS.composers, p('Ghost Writer', 'Q999999999')] }]
    const { people, missing } = await pullPeople(shows, fixtures)
    const ghost = people.find((x) => x.qid === 'Q999999999')
    expect(missing).toEqual(['Q999999999'])
    expect(ghost).toMatchObject({ name: 'Ghost Writer', has_entity: false, enwiki: null, image: null })
  })

  it('keys identity on the qid: a renamed enwiki title changes nothing but the title', async () => {
    const renamed: typeof fixtures = async (req) => {
      const res = JSON.parse(JSON.stringify(await fixtures(req))) as { results?: { bindings: { enwiki?: { value: string } }[] } }
      for (const b of res.results?.bindings ?? []) if (b.enwiki) b.enwiki.value = 'Renamed Page'
      return res
    }
    const a = (await pullPeople([HEIGHTS], fixtures)).people
    const b = (await pullPeople([HEIGHTS], renamed)).people
    expect(b.map((x) => x.qid)).toEqual(a.map((x) => x.qid))
    expect(b.map((x) => x.credits)).toEqual(a.map((x) => x.credits))
    expect(b[0].enwiki).toBe('Renamed Page')
  })
})

describe('cast resolution is opt-in (the weekly job runs the default people pull)', () => {
  const dataFile = join(tmp, 'cast-shows.json')
  const catalogDir = join(tmp, 'cast-catalog')
  mkdirSync(join(catalogDir, 'shows'), { recursive: true })
  writeFileSync(dataFile, JSON.stringify({ shows: [CANDIDE] }))
  writeFileSync(join(catalogDir, 'shows/105.json'), JSON.stringify({ shows: { [HEIGHTS.slug]: HEIGHTS } }))
  const castFiles = (name: string) => ({
    contentDir: 'content/shows',
    flagshipsFile: 'data/flagships.json',
    qidsFile: join(tmp, `${name}-qids.json`),
    unresolvedFile: join(tmp, `${name}-unresolved.json`),
  })
  const seen: string[] = []
  const spy: typeof fixtures = async (req) => {
    seen.push(req.path)
    return fixtures(req)
  }

  it('does not request or rewrite anything cast-related when resolve is false', async () => {
    const cast = { ...castFiles('off'), resolve: false }
    writeFileSync(cast.qidsFile, readFileSync('data/cast-qids.json'))
    const before = readFileSync(cast.qidsFile, 'utf8')
    const code = await runPeople({ dataFile, catalogDir, outDir: join(tmp, 'cast-off'), now: () => 'T', log: () => {}, fetcher: spy, cast })
    expect(code).toBe(0)
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.filter((path) => path.startsWith('cast/'))).toEqual([])
    expect(readFileSync(cast.qidsFile, 'utf8')).toBe(before)
    expect(existsSync(cast.unresolvedFile)).toBe(false)
  })

  it('does request the cast resolver when resolve is true', async () => {
    seen.length = 0
    const cast = { ...castFiles('on'), resolve: true }
    await runPeople({ dataFile, catalogDir, outDir: join(tmp, 'cast-on'), now: () => 'T', log: () => {}, fetcher: spy, cast })
    expect(seen.some((path) => path.startsWith('cast/'))).toBe(true)
  })

  it('wires the scripts so: pull:people never resolves, pull:cast does', () => {
    const scripts = (JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }).scripts
    expect(scripts['pull:people']).not.toContain('--resolve-cast')
    expect(scripts['pull:cast']).toContain('--resolve-cast')
    expect(readFileSync('scripts/pull-people.ts', 'utf8')).toContain("resolve: resolveCast")
    const workflow = load(readFileSync('../.github/workflows/refresh-data.yml', 'utf8')) as { jobs: { refresh: { steps: { run?: string }[] } } }
    expect(workflow.jobs.refresh.steps.filter((st) => st.run?.includes('pull:cast') || st.run?.includes('--resolve-cast'))).toEqual([])
  })
})

describe('runPeople (temp dir)', () => {
  const dataFile = join(tmp, 'shows.json')
  const catalogDir = join(tmp, 'catalog')
  mkdirSync(join(catalogDir, 'shows'), { recursive: true })
  writeFileSync(dataFile, JSON.stringify({ shows: [CANDIDE] }))
  writeFileSync(join(catalogDir, 'shows/105.json'), JSON.stringify({ shows: { [HEIGHTS.slug]: HEIGHTS } }))
  const opts = { dataFile, catalogDir, now: () => 'T', log: () => {} }

  it('reads flagship and catalogue shows', async () => {
    expect((await loadCreditedShows(opts)).map((s) => s.slug)).toEqual(['candide', 'in-the-heights'])
  })

  it('writes an index plus shards keyed by shardOf(qid)', async () => {
    const outDir = join(tmp, 'out')
    expect(await runPeople({ ...opts, outDir, fetcher: fixtures })).toBe(0)
    const index = JSON.parse(readFileSync(join(outDir, 'index.json'), 'utf8')) as PeopleIndex
    expect(index.meta).toEqual({ generated_at: 'T', live: true, count: 3, missing: [] })
    expect(index.people.Q1646482).toEqual({ name: 'Lin-Manuel Miranda' })
    const shard = JSON.parse(readFileSync(join(outDir, `${shardOf('Q1646482')}.json`), 'utf8')) as PeopleShard
    expect(shard.people.Q1646482.credits).toHaveLength(2)
  })

  it('removes stale shards and writes nothing at all when a request fails', async () => {
    const outDir = join(tmp, 'out2')
    mkdirSync(outDir)
    writeFileSync(join(outDir, '000.json'), '{"stale":true}')
    expect(await runPeople({ ...opts, outDir, fetcher: fixtures })).toBe(0)
    expect(existsSync(join(outDir, '000.json')) && readFileSync(join(outDir, '000.json'), 'utf8').includes('stale')).toBe(false)

    const failing = join(tmp, 'out3')
    const broken = async () => {
      throw new Error('HTTP 500')
    }
    expect(await runPeople({ ...opts, outDir: failing, fetcher: broken })).toBe(1)
    expect(existsSync(failing)).toBe(false)
  })
})

const credited = await loadCreditedShows({ dataFile: 'data/shows.json', catalogDir: 'public/catalog' })
// Original casts as written in the write-ups, and what the cast pull resolved them to.
const castEntries = await loadCastEntries('content/shows')
const castQids = JSON.parse(readFileSync('data/cast-qids.json', 'utf8')) as Record<string, Record<string, string>>
const castQidOf = (e: { slug: string; name: string }) => castQids[e.slug]?.[e.name]

describe('committed data (public/people against public/catalog and data/shows.json)', () => {
  const slugs = new Set(credited.map((s) => s.slug))
  const index = JSON.parse(readFileSync('public/people/index.json', 'utf8')) as PeopleIndex
  const shardFiles = readdirSync('public/people').filter((f) => /^\d{3}\.json$/.test(f))
  const people = new Map<string, Person>()
  for (const f of shardFiles) {
    const shard = JSON.parse(readFileSync(join('public/people', f), 'utf8')) as PeopleShard
    for (const [qid, person] of Object.entries(shard.people)) {
      expect(shardOf(qid), `${qid} is in the wrong shard`).toBe(f.slice(0, 3))
      people.set(qid, person)
    }
  }

  it('covers every credited qid exactly, and the index matches the shards', () => {
    const want = new Set([
      ...credited.flatMap((s) => [...s.composers, ...s.lyricists, ...s.librettists].map((c) => c.qid)),
      ...castEntries.flatMap((e) => castQidOf(e) ?? []),
    ])
    expect([...people.keys()].sort()).toEqual([...want].sort())
    expect(Object.keys(index.people).sort()).toEqual([...want].sort())
    expect(index.meta.count).toBe(want.size)
  })

  it('points every reverse credit at an existing show slug (catalogue or flagship)', () => {
    for (const person of people.values()) {
      expect(person.credits.length, person.qid).toBeGreaterThan(0)
      for (const c of person.credits) expect(slugs.has(c.slug), `${person.qid} -> ${c.slug}`).toBe(true)
    }
  })

  it('has every reverse credit really present on that show (cast: checked against the YAML)', () => {
    const bySlug = new Map(credited.map((s) => [s.slug, s]))
    const field = { composer: 'composers', lyricist: 'lyricists', librettist: 'librettists' } as const
    for (const person of people.values()) {
      for (const c of person.credits) {
        if (c.role === 'cast') {
          const entry = castEntries.find((e) => e.slug === c.slug && e.character === c.character && castQidOf(e) === person.qid)
          expect(entry, `${person.qid} cast ${c.slug} ${c.character}`).toBeDefined()
        } else {
          expect(bySlug.get(c.slug)?.[field[c.role]].some((x) => x.qid === person.qid), `${person.qid} ${c.role} ${c.slug}`).toBe(true)
        }
      }
    }
  })

  it('credits every resolved YAML cast member as cast, with the character as written', () => {
    for (const e of castEntries) {
      const qid = castQidOf(e)
      if (!qid) continue
      expect(people.get(qid)?.credits, `${e.name} in ${e.slug}`).toContainEqual({ slug: e.slug, role: 'cast', character: e.character })
    }
  })

  it('records license and author for every photo, and lists no-entity qids in meta', () => {
    for (const person of people.values()) {
      if (person.image) expect(person.image.license && person.image.author && person.image.source_url).toBeTruthy()
      expect(person.has_entity).toBe(!index.meta.missing.includes(person.qid))
    }
  })
})
