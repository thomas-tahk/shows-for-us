import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { offlineFetcher } from '../scripts/fetchers.ts'
import { nameQuery, parsePages, performerQuery, resolveCast, type CastEntry } from '../scripts/cast-lib.ts'
import { collectCredits } from '../scripts/people-lib.ts'
import { loadCastEntries } from '../scripts/people-run.ts'

// (slug, name as written in the write-up) -> qid. Each qid was checked by hand on its wikidata.org item page:
// label, description, P31 = Q5, a performer P106, and the enwiki sitelink naming the same person.
const EXPECTED: [string, string, string][] = [
  ['hamilton', 'Leslie Odom Jr.', 'Q18089198'], // Leslie Odom Jr., American actor and singer (born 1981)
  ['hamilton', 'Phillipa Soo', 'Q20974033'], // Phillipa Soo, American actress
  ['hamilton', 'Daveed Diggs', 'Q20973977'], // Daveed Diggs, American actor and rapper
  ['hamilton', 'Renée Elise Goldsberry', 'Q2816311'], // Renée Elise Goldsberry, American actress and singer
  ['hamilton', 'Christopher Jackson', 'Q20973972'], // Christopher Jackson, American actor, singer, musician, and composer; enwiki "Christopher Jackson (actor)"; originated George Washington (the plain name redirects to "Chris Jackson")
  ['hamilton', 'Lin-Manuel Miranda', 'Q1646482'], // Lin-Manuel Miranda, American songwriter and composer (born 1980)
  ['les-miserables', 'Colm Wilkinson', 'Q1110119'], // Colm Wilkinson, Irish tenor
  ['les-miserables', 'Patti LuPone', 'Q270324'], // Patti LuPone, American actress and singer (born 1949)
  ['rent', 'Idina Menzel', 'Q157400'], // Idina Menzel, American actress and singer
  ['rent', 'Anthony Rapp', 'Q39983'], // Anthony Rapp, American actor and singer
  ['rent', 'Taye Diggs', 'Q534006'], // Taye Diggs, American actor
  ['rent', 'Jesse L. Martin', 'Q728496'], // Jesse L. Martin, American stage, musical theatre, film and television actor
  ['the-book-of-mormon', 'Josh Gad', 'Q1190319'], // Josh Gad, American actor (born 1981)
  ['the-book-of-mormon', 'Andrew Rannells', 'Q560516'], // Andrew Rannells, American actor
  ['the-book-of-mormon', 'Michael Potts', 'Q6833594'], // Michael Potts, American actor (enwiki "Michael Potts (actor)"; Q6848433 "Mike Potts" is a disambiguation page)
  ['kinky-boots', 'Billy Porter', 'Q4913177'], // Billy Porter, American singer and actor
  ['dear-evan-hansen', 'Ben Platt', 'Q16236455'], // Ben Platt, American actor and singer (born 1993)
  ['the-phantom-of-the-opera', 'Michael Crawford', 'Q656035'], // Michael Crawford, British actor and singer
  ['the-phantom-of-the-opera', 'Sarah Brightman', 'Q151814'], // Sarah Brightman, British singer and actress
  ['maybe-happy-ending', 'Darren Criss', 'Q295502'], // Darren Criss, American actor and singer
  ['next-to-normal', 'Aaron Tveit', 'Q321770'], // Aaron Tveit, American singer actor
  ['the-lion-king', 'Samuel E. Wright', 'Q926362'], // Samuel E. Wright, American actor (1946-2021)
  ['a-strange-loop', 'Larry Owens', 'Q111952573'], // Larry Owens, American comedian, actor, writer, and singer (enwiki "Larry Owens (actor)"; Q132856877 is a disambiguation page)
  ['maybe-happy-ending', 'Helen J Shen', 'Q132778643'], // American actress; enwiki "Helen J. Shen" (the name as written redirects there)
]

const flagships = JSON.parse(readFileSync('data/flagships.json', 'utf8')) as { slug: string; enwiki: string }[]
const enwiki = Object.fromEntries(flagships.map((f) => [f.slug, f.enwiki]))
const entries = await loadCastEntries('content/shows')
const recorded = await resolveCast(entries, enwiki, offlineFetcher('fixtures'))
const committed = JSON.parse(readFileSync('data/cast-qids.json', 'utf8')) as Record<string, Record<string, string>>
const committedUnresolved = JSON.parse(readFileSync('data/cast-unresolved.json', 'utf8')) as { slug: string; name: string; reason: string }[]
const peopleQids = new Set(
  readdirSync('public/people')
    .filter((f) => /^\d{3}\.json$/.test(f))
    .flatMap((f) => Object.keys((JSON.parse(readFileSync(`public/people/${f}`, 'utf8')) as { people: object }).people)),
)

describe('cast resolution against the recorded responses', () => {
  it.each(EXPECTED)('%s / %s -> %s', (slug, name, qid) => {
    expect(recorded.resolved[slug]?.[name]).toBe(qid)
    // The committed map is the output of a past live run; it may legitimately differ from the recordings
    // after Wikidata drift, so it is only required to be well-formed (below), not equal to them.
    expect(committed[slug]?.[name]).toBe(qid)
  })

  it('accounts for every cast name exactly once, resolved or unresolved', () => {
    const resolved = entries.filter((e) => recorded.resolved[e.slug]?.[e.name])
    const unresolved = entries.filter((e) => recorded.unresolved.some((u) => u.slug === e.slug && u.name === e.name))
    expect(resolved.length + unresolved.length).toBe(entries.length)
    expect(unresolved.length).toBeGreaterThan(0)
  })

  it('leaves the ambiguous and unfindable names unresolved, with a reason', () => {
    const reason = (slug: string, name: string) => recorded.unresolved.find((u) => u.slug === slug && u.name === name)?.reason
    expect(recorded.unresolved.some((u) => u.name === 'Christopher Jackson')).toBe(false)
    expect(reason('jersey-boys', 'Daniel Reichard')).toMatch(/no human performer/)
  })

  it('has a well-formed committed map: known slugs and names, valid qids, each qid present in public/people', () => {
    const written = new Set(entries.map((e) => `${e.slug}\0${e.name}`))
    for (const [slug, names] of Object.entries(committed)) {
      for (const [name, qid] of Object.entries(names)) {
        expect(written.has(`${slug}\0${name}`), `${slug} / ${name} is not in the write-ups`).toBe(true)
        expect(qid).toMatch(/^Q[1-9]\d*$/)
        expect(peopleQids.has(qid), `${qid} (${name}) missing from public/people`).toBe(true)
      }
    }
  })

  it('has a committed unresolved list that, with the map, accounts for every name once', () => {
    const resolved = entries.filter((e) => committed[e.slug]?.[e.name])
    const unresolved = entries.filter((e) => committedUnresolved.some((u) => u.slug === e.slug && u.name === e.name))
    expect(resolved.length + unresolved.length).toBe(entries.length)
    expect(committedUnresolved.every((u) => u.reason.length > 0)).toBe(true)
  })
})

describe('resolution rules (synthetic responses)', () => {
  const entry = (name: string): CastEntry => ({ slug: 's', name, character: 'X' })
  const links = (...titles: string[]) => ({ parse: { links: titles.map((title) => ({ ns: 0, title })) } })
  const pages = (title: string, props?: object) => ({ query: { pages: [{ title, pageprops: props }] } })
  const sparql = (...rows: object[]) => ({ results: { bindings: rows } })
  const item = (q: string) => ({ item: { value: `http://www.wikidata.org/entity/${q}` } })
  const fetcherFor = (parts: { links: unknown; pages: unknown; performers?: unknown; names?: unknown }) => async (req: { path: string }) =>
    req.path.startsWith('cast/links') ? parts.links : req.path.startsWith('cast/pages') ? parts.pages : req.path.startsWith('cast/performers') ? (parts.performers ?? sparql()) : (parts.names ?? sparql())

  it('takes a linked page whose item is a human performer', async () => {
    const f = fetcherFor({ links: links('Ann Actor'), pages: pages('Ann Actor', { wikibase_item: 'Q1' }), performers: sparql(item('Q1')) })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, f)).resolved).toEqual({ s: { 'Ann Actor': 'Q1' } })
  })

  it('rejects a linked page whose item is not a performer, and does not fall back to a label match', async () => {
    const f = fetcherFor({ links: links('Ann Actor'), pages: pages('Ann Actor', { wikibase_item: 'Q1' }), performers: sparql(), names: sparql({ name: { value: 'Ann Actor' }, ...item('Q2') }) })
    const r = await resolveCast([entry('Ann Actor')], { s: 'S' }, f)
    expect(r.resolved).toEqual({})
    expect(r.unresolved[0].reason).toMatch(/not a human with a performer occupation/)
  })

  it('rejects a name that links to a disambiguation page', async () => {
    const f = fetcherFor({ links: links('Ann Actor'), pages: pages('Ann Actor', { wikibase_item: 'Q1', disambiguation: '' }) })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, f)).unresolved[0].reason).toMatch(/disambiguation/)
  })

  it('takes one exact label match when the article does not link the name, and refuses two', async () => {
    const one = fetcherFor({ links: links(), pages: { query: { pages: [{ title: 'Ann Actor', missing: true }] } }, names: sparql({ name: { value: 'Ann Actor' }, ...item('Q7') }) })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, one)).resolved).toEqual({ s: { 'Ann Actor': 'Q7' } })
    const two = fetcherFor({ links: links(), pages: { query: { pages: [{ title: 'Ann Actor', missing: true }] } }, names: sparql({ name: { value: 'Ann Actor' }, ...item('Q7') }, { name: { value: 'Ann Actor' }, ...item('Q8') }) })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, two)).unresolved[0].reason).toMatch(/ambiguous label: Q7, Q8/)
  })

  it('takes a qualified link "Name (actor)" and resolves that link\'s own page, even when the plain name redirects elsewhere', async () => {
    const pagesRes = { query: { redirects: [{ from: 'Ann Actor', to: 'Ann A.' }], pages: [{ title: 'Ann A.', pageprops: { wikibase_item: 'Q5' } }, { title: 'Ann Actor (actor)', pageprops: { wikibase_item: 'Q1' } }] } }
    const f = fetcherFor({ links: links('Ann Actor (actor)'), pages: pagesRes, performers: sparql(item('Q1')) })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, f)).resolved).toEqual({ s: { 'Ann Actor': 'Q1' } })
  })

  it('still applies the performer check to a qualified link', async () => {
    const f = fetcherFor({ links: links('Ann Actor (politician)'), pages: pages('Ann Actor (politician)', { wikibase_item: 'Q1' }), performers: sparql() })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, f)).unresolved[0].reason).toMatch(/not a human with a performer occupation/)
  })

  it('ignores qualified links for another name, a different prefix, or a disambiguation page', async () => {
    const other = fetcherFor({ links: links('Ann Actorson (actor)', 'The Ann Actor (film)'), pages: { query: { pages: [{ title: 'Ann Actor', missing: true }] } } })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, other)).unresolved[0].reason).toMatch(/not linked/)
    const disamb = fetcherFor({ links: links('Ann Actor (disambiguation)'), pages: pages('Ann Actor (disambiguation)', { wikibase_item: 'Q1', disambiguation: '' }), performers: sparql(item('Q1')) })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, disamb)).unresolved[0].reason).toMatch(/not linked/)
  })

  it('refuses two different qualified links', async () => {
    const pagesRes = { query: { pages: [{ title: 'Ann Actor (actor)', pageprops: { wikibase_item: 'Q1' } }, { title: 'Ann Actor (singer)', pageprops: { wikibase_item: 'Q2' } }] } }
    const f = fetcherFor({ links: links('Ann Actor (actor)', 'Ann Actor (singer)'), pages: pagesRes, performers: sparql(item('Q1'), item('Q2')) })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, f)).unresolved[0].reason).toMatch(/several pages: Q1, Q2/)
  })

  it('does not take an unlinked page just because the title matches', async () => {
    const f = fetcherFor({ links: links('Other'), pages: pages('Ann Actor', { wikibase_item: 'Q1' }), performers: sparql(item('Q1')) })
    expect((await resolveCast([entry('Ann Actor')], { s: 'S' }, f)).resolved).toEqual({})
  })
})

describe('queries and parsing', () => {
  it('filters on human (Q5) and the performer occupation roots', () => {
    const q = performerQuery(['Q1'])
    expect(q).toContain('wdt:P31 wd:Q5')
    for (const root of ['Q33999', 'Q177220', 'Q5716684', 'Q713200']) expect(q).toContain(`wd:${root}`)
    expect(nameQuery(['A "B"'])).toContain('"A \\"B\\""@en')
  })

  it('follows normalisation and redirects to the final page', () => {
    const res = { query: { redirects: [{ from: 'Helen J Shen', to: 'Helen J. Shen' }], pages: [{ title: 'Helen J. Shen', pageprops: { wikibase_item: 'Q9' } }] } }
    expect(parsePages(res, ['Helen J Shen']).get('Helen J Shen')).toEqual({ title: 'Helen J. Shen', qid: 'Q9', disambiguation: false })
  })
})

describe('cast credits', () => {
  it('become reverse credits with the character, one per show and character', () => {
    const show = { slug: 'hamilton', composers: [], lyricists: [], librettists: [], cast: [
      { name: 'Daveed Diggs', qid: 'Q20973977', character: 'Lafayette / Thomas Jefferson' },
      { name: 'Daveed Diggs', qid: 'Q20973977', character: 'Lafayette / Thomas Jefferson' },
    ] }
    expect(collectCredits([show]).credits.get('Q20973977')).toEqual([{ slug: 'hamilton', role: 'cast', character: 'Lafayette / Thomas Jefferson' }])
  })
})
