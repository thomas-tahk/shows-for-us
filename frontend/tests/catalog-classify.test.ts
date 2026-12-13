import { describe, expect, it } from 'vitest'
import { classifyShow, FORM_WORDS } from '../scripts/catalog-classify.ts'
import { fetchListing, pullCatalog, summarySanity } from '../scripts/catalog-lib.ts'
import type { Fetcher } from '../scripts/pull-lib.ts'

// Intros below are paraphrased stand-ins for the real articles, not quoted Wikipedia text.
const JCS = 'Jesus Christ Superstar is a sung-through rock opera with music by Andrew Lloyd Webber.'
const COMET = 'Natasha, Pierre & The Great Comet of 1812 is a musical adapted from a section of War and Peace.'
const VAMPIRES = 'Dance of the Vampires is a musical based on a Polanski film.'
const FLORODORA = 'Florodora is an Edwardian musical comedy in two acts.'
const ALMAHIDE = 'Almahide is an opera in three acts, sung in Italian.'
const BAJAZET = 'Bajazet is an opera pasticcio first staged in Venice.'
const MESSIAH = 'The Messiah is an oratorio for soloists and choir.'

describe('classifyShow: text first, class as fallback', () => {
  it.each([
    ['rock opera counts as musical (overrides class-drop)', JCS, true, 'text-keep'],
    ['musical overrides class-drop', COMET, true, 'text-keep'],
    ['musical overrides class-drop (2)', VAMPIRES, true, 'text-keep'],
    ['musical comedy overrides class-drop', FLORODORA, true, 'text-keep'],
    ['opera overrides class-keep', ALMAHIDE, false, 'text-drop'],
    ['opera pasticcio overrides class-keep', BAJAZET, false, 'text-drop'],
    ['oratorio, class agrees', MESSIAH, true, 'text-drop'],
    ['musical, class agrees', COMET, false, 'text-keep'],
  ])('%s', (_name, text, excludedByClass, want) => {
    expect(classifyShow(text, excludedByClass)).toBe(want)
  })

  it('both signals: falls back to the class', () => {
    const both = 'It is an opera and also a musical.'
    expect(classifyShow(both, true)).toBe('class-drop')
    expect(classifyShow(both, false)).toBe('class-keep')
  })

  it('neither signal or no summary: falls back to the class', () => {
    expect(classifyShow('A show about a cat.', true)).toBe('class-drop')
    expect(classifyShow('A show about a cat.', false)).toBe('class-keep')
    expect(classifyShow(undefined, true)).toBe('class-drop')
    expect(classifyShow(undefined, false)).toBe('class-keep')
  })

  it('only looks at the first 250 characters', () => {
    const late = `${'A show about a cat. '.repeat(14)}It is an opera.`
    expect(late.indexOf('opera')).toBeGreaterThan(250)
    expect(classifyShow(late, false)).toBe('class-keep')
  })

  it('is case-insensitive; pop opera counts as musical; accented opéra is a drop word', () => {
    expect(classifyShow('X is a Pop Opera.', true)).toBe('text-keep')
    expect(classifyShow('X is a pop opera.', true)).toBe('text-keep')
    expect(classifyShow('X is an Opéra comique.', false)).toBe('text-drop')
    expect(classifyShow('X is a Ballet.', false)).toBe('text-drop')
  })

  it('whole words only: "musicals"/"operations" do not match', () => {
    expect(classifyShow('X deals with operations.', true)).toBe('class-drop')
    expect(classifyShow('X is about musicals.', false)).toBe('class-keep')
  })
})

describe('polish (#18)', () => {
  const THREEPENNY = 'The Threepenny Opera is a play with music by Kurt Weill, adapted from John Gay\'s ballad opera, The Beggar\'s Opera.'
  it('"play with music" counts as musical', () => {
    expect(classifyShow('X is a play with music by Y.', true)).toBe('text-keep')
  })
  it('Threepenny is not text-drop (own title stripped; the Beggar\'s Opera mention makes it mixed)', () => {
    expect(classifyShow(THREEPENNY, false, 'The Threepenny Opera')).not.toBe('text-drop')
    expect(classifyShow('The Threepenny Opera is a play with music by Kurt Weill.', true, 'The Threepenny Opera')).toBe('text-keep')
  })
  it('an opera whose title contains "Opera" is still text-drop; title stripped ignores "(disambiguation)"', () => {
    expect(classifyShow('The Opera Ghost is an opera in two acts.', false, 'The Opera Ghost')).toBe('text-drop')
    expect(classifyShow('Opera Night (opera) is a one-act opera.', false, 'Opera Night (opera)')).toBe('text-drop')
  })
  it('title that carries the only signal: stripped window is neutral, so the unstripped one decides', () => {
    expect(classifyShow('Ballet Comique de la Reine was an elaborate court spectacle in 1581.', false, 'Ballet Comique de la Reine')).toBe('text-drop')
    expect(classifyShow('NHS The Musical premiered in 2019.', true, 'NHS the Musical')).toBe('text-keep')
    expect(classifyShow('Tom Sawyer: A Ballet in Three Acts is a work after Twain.', false, 'Tom Sawyer: A Ballet in Three Acts')).toBe('text-drop')
  })
  it('title is matched as whole words only', () => {
    expect(classifyShow('Operation is an opera.', false, 'Opera')).toBe('text-drop')
  })
  it.each(['ballets', 'operettas', 'opéras', 'oratorios', 'cantatas', 'masques', 'zarzuelas', 'operas'])('plural %s is a form word', (w) => {
    expect(classifyShow(`X is among the ${w} of Y.`, false)).toBe('text-drop')
  })
  it.each(['rock opera', 'rock-opera', 'pop-opera', 'Rock Operas'])('%s counts as musical', (w) => {
    expect(classifyShow(`X is a ${w} by Y.`, true)).toBe('text-keep')
  })
  it('one shared form-word regex serves the summary sanity metric', () => {
    expect(FORM_WORDS.test('ballets')).toBe(true)
    const shows = [{ title: 'A', summary: { text: 'A is among the zarzuelas.' } }, { title: 'B', summary: { text: 'B is a play with music.' } }] as never
    expect(summarySanity(shows).suspect).toBe(1)
    expect(summarySanity(shows).musical).toBe(1)
  })
})

const bind = (qid: string, title: string, excluded?: string) => ({
  item: { type: 'uri', value: `http://www.wikidata.org/entity/${qid}` },
  enwiki: { type: 'literal', value: title },
  ...(excluded ? { excludedByClass: { type: 'literal', value: excluded } } : {}),
})

describe('tuning (#65): general text rules', () => {
  it.each([
    ['Foo is a musical composition for choir.', true],
    ['Foo is a musical setting of a play.', true],
    ['Foo is a musical entertainment in one act.', true],
  ])('"musical" naming a non-stage piece is no signal: %s', (text, excluded) => {
    expect(classifyShow(text, excluded, 'Bar')).toBe(excluded ? 'class-drop' : 'class-keep')
  })
  it.each(['Foo is a musical comedy film directed by Bar.', 'Foo is a musical revue with lyrics by Bar.'])('musical film or revue drops: %s', (text) => {
    expect(classifyShow(text, false, 'Bar')).toBe('text-drop')
  })
  it('a real musical still keeps when later text mentions a film', () => {
    expect(classifyShow('Foo is a musical with music by Bar. A film adaptation followed.', false, 'Baz')).toBe('text-keep')
  })
  it.each(['Foo is a revue first staged in 1950.', 'Foo is a 1958 comedy film.', 'Foo is a dance by Bar.', 'Foo was an episode of a television series.'])(
    'first sentence naming a non-stage form drops, even with class flag unset: %s',
    (text) => expect(classifyShow(text, false, 'Bar')).toBe('text-drop'),
  )
  it('folk opera is an opera; rock opera is still a musical', () => {
    expect(classifyShow('Foo is a folk opera in one act.', false, 'Bar')).toBe('text-drop')
    expect(classifyShow('Foo is a rock opera.', true, 'Bar')).toBe('text-keep')
  })
})

describe('tuning round 2 (#65)', () => {
  it('"musical numbers" is no musical signal; a revue is dropped', () => {
    expect(classifyShow('Foo was a 1922 revue featuring popular musical numbers and comedy acts.', false, 'Bar')).toBe('text-drop')
  })
  it('a self-described musical revue/film drops even if a later sentence says "the musical"', () => {
    expect(classifyShow('Foo is a musical revue in two acts. The musical contained songs by Bar.', false, 'Baz')).toBe('text-drop')
    expect(classifyShow('Foo is a stage musical based on the 1980 musical film of the same name.', false, 'Baz')).toBe('text-keep')
  })
  it.each([
    'Jo Bloggs (born 1949) is an Australian composer for stage musicals.',
    'Jo Bloggs (born 1945) is a modern Russian composer. He wrote musicals.',
    'Jo Bloggs is an English musician and songwriter.',
  ])('a person intro drops, even if it mentions musicals: %s', (text) => {
    expect(classifyShow(text, false, 'Foo')).toBe('text-drop')
  })
  it('"is a musical by composer X" is not a person intro', () => {
    expect(classifyShow('Foo is a Hungarian musical by composer Bar.', true, 'Baz')).toBe('text-keep')
    expect(classifyShow('Foo is a one-act musical by composer Bar and librettist Baz.', false, 'Q')).toBe('text-keep')
  })
})

describe('listing keeps everything and reports excludedByClass', () => {
  it('parses the boolean; missing means false', async () => {
    const f: Fetcher = async () => ({ results: { bindings: [bind('Q1', 'A', 'true'), bind('Q2', 'B', 'false'), bind('Q3', 'C')] } })
    const out = await fetchListing(f)
    expect(out.map((e) => e.excludedByClass)).toEqual([true, false, false])
  })
})

describe('pullCatalog applies the classification', () => {
  const items = [
    bind('Q1', 'Jesus Christ Superstar', 'true'),
    bind('Q2', 'Almahide', 'false'),
    bind('Q3', 'Plain Class Keep', 'false'),
    bind('Q4', 'Plain Class Drop', 'true'),
    bind('Q5', 'Florodora', 'true'),
  ]
  const text: Record<string, string> = {
    'Jesus Christ Superstar': JCS,
    Almahide: ALMAHIDE,
    Florodora: FLORODORA,
  }
  function run() {
    const detailQids: string[] = []
    const fetcher: Fetcher = async (req) => {
      if (req.path.startsWith('catalog/list')) return { results: { bindings: items } }
      if (req.path.startsWith('catalog/items')) {
        detailQids.push(...(decodeURIComponent(req.url).match(/wd:Q\d+/g) ?? []))
        return { results: { bindings: [] } }
      }
      const titles = (new URL(req.url).searchParams.get('titles') ?? '').split('|')
      return { batchcomplete: true, query: { pages: titles.map((t) => ({ title: t, extract: text[t] })) } }
    }
    const logs: string[] = []
    const shows = pullCatalog([], fetcher, { log: (m) => logs.push(m) })
    return { shows, detailQids, logs }
  }

  it('keeps text-keep and class-keep, drops the rest; details only for kept', async () => {
    const { shows, detailQids } = run()
    expect((await shows).map((s) => s.title).sort()).toEqual(['Florodora', 'Jesus Christ Superstar', 'Plain Class Keep'])
    expect(detailQids.sort()).toEqual(['wd:Q1', 'wd:Q3', 'wd:Q5'])
  })

  it('logs counts per decision path and the overriding examples', async () => {
    const { shows, logs } = run()
    await shows
    const text = logs.join('\n')
    expect(text).toMatch(/text-keep: 2/)
    expect(text).toMatch(/text-drop: 1/)
    expect(text).toMatch(/class-keep: 1/)
    expect(text).toMatch(/class-drop: 1/)
    expect(text).toMatch(/text-keep overriding class \(2\)[^\n]*Jesus Christ Superstar; Florodora/)
    expect(text).toMatch(/text-drop overriding class \(1\)[^\n]*Almahide/)
  })
})
