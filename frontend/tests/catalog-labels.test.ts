import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { explainDecision } from '../scripts/catalog-classify.ts'
import { formatScore, keptByFilter, labelProblems, scoreSplit, type FixtureRecord, type LabelEntry } from '../scripts/catalog-labels.ts'

const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T
const fixture = read<{ meta: { count: number }; candidates: FixtureRecord[] }>('fixtures/catalog-labels/candidates.json')
const labels = read<LabelEntry[]>('data/catalog-labels.json')

const entry = (over: Partial<LabelEntry> = {}): LabelEntry => ({ qid: 'Q1', title: 'A', label: 'musical', source: 'https://example.org/a', split: 'tune', ...over })
const cand = (qid: string, kept: boolean) => ({ qid, kept })

describe('labelProblems (unit)', () => {
  it('accepts a sourced label with a known qid', () => {
    expect(labelProblems([entry()], [cand('Q1', true)])).toEqual([])
  })
  it.each([
    ['empty source', { source: '' }],
    ['missing source', { source: undefined as unknown as string }],
    ['non-http source', { source: 'ftp://example.org/a' }],
    ['prose source', { source: 'I just know' }],
  ])('fails on %s', (_n, over) => {
    expect(labelProblems([entry(over)], [cand('Q1', true)]).join()).toMatch(/source is not an http/)
  })
  it('fails on a qid missing from the candidates', () => {
    expect(labelProblems([entry({ qid: 'Q9' })], [cand('Q1', true)]).join()).toMatch(/not in candidates/)
  })
  it('fails on bad label, bad split, duplicate qid', () => {
    const p = labelProblems([entry({ label: 'play' as never }), entry({ split: 'x' as never })], [cand('Q1', true)]).join()
    expect(p).toMatch(/label "play"/)
    expect(p).toMatch(/split "x"/)
    expect(p).toMatch(/duplicate/)
  })
})

describe('scoreSplit (unit)', () => {
  const ls = [entry({ qid: 'Q1' }), entry({ qid: 'Q2' }), entry({ qid: 'Q3', label: 'opera' }), entry({ qid: 'Q4', label: 'other' }), entry({ qid: 'Q5', split: 'holdout' })]
  const cs = [cand('Q1', true), cand('Q2', false), cand('Q3', true), cand('Q4', false), cand('Q5', true)]
  it('computes precision and recall per split', () => {
    expect(scoreSplit(ls, cs, 'tune')).toMatchObject({ n: 4, truePositive: 1, falsePositive: 1, falseNegative: 1, precision: 0.5, recall: 0.5 })
    expect(scoreSplit(ls, cs, 'holdout')).toMatchObject({ n: 1, precision: 1, recall: 1 })
  })
  it('is null, not NaN, when a split has no positives', () => {
    expect(scoreSplit([], cs, 'tune')).toMatchObject({ precision: null, recall: null })
  })
})

describe('keptByFilter runs the classifier on the stored inputs', () => {
  const rec = (extract: string, excludedByClass: boolean): FixtureRecord => ({ qid: 'Q1', title: 'Foo', enwiki: 'Foo', excludedByClass, extract })
  it('keeps a musical and drops an opera, whatever the class flag says', () => {
    expect(keptByFilter([rec('Foo is a musical.', true)])[0].kept).toBe(true)
    expect(keptByFilter([rec('Foo is an opera in three acts.', false)])[0].kept).toBe(false)
  })
})

describe('explainDecision reasons', () => {
  it.each([
    ['Foo is a musical.', false, 'text-keep', 'intro names musical'],
    ['Foo is an opera in three acts.', false, 'text-drop', 'intro names opera'],
    ['Foo is a work.', true, 'class-drop', 'intro silent; class flag set'],
    ['Foo is a work.', false, 'class-keep', 'intro silent; class flag not set'],
    ['It is an opera and also a musical.', true, 'class-drop', 'intro mixed; class flag set'],
  ])('%s', (text, excluded, decision, reason) => {
    expect(explainDecision(text, excluded, 'Bar')).toEqual({ decision, reason })
  })
})

describe('hand labels vs the current filter', () => {
  it('every label has an http(s) source and a qid in the candidates fixture', () => {
    expect(labelProblems(labels, fixture.candidates)).toEqual([])
  })
  it('fixture holds exactly the labelled qids and meta.count matches', () => {
    expect(fixture.meta.count).toBe(fixture.candidates.length)
    expect(fixture.candidates.map((c) => c.qid).sort()).toEqual(labels.map((l) => l.qid).sort())
  })
  it('has both splits, roughly balanced', () => {
    const holdout = labels.filter((l) => l.split === 'holdout').length
    expect(holdout).toBeGreaterThan(labels.length * 0.4)
    expect(holdout).toBeLessThan(labels.length * 0.6)
  })
  it('reports precision and recall (tune; holdout only with LABELS_HOLDOUT=1)', () => {
    const kept = keptByFilter(fixture.candidates)
    const splits = process.env.LABELS_HOLDOUT === '1' ? (['tune', 'holdout'] as const) : (['tune'] as const)
    for (const split of splits) {
      const s = scoreSplit(labels, kept, split)
      process.stdout.write(`${formatScore(split, s)}\n`)
      expect(s.n).toBeGreaterThan(0)
    }
  })
})
