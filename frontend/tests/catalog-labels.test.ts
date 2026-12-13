import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { formatScore, labelProblems, scoreSplit, type LabelEntry } from '../scripts/catalog-labels.ts'
import { classifyShow, explainDecision } from '../scripts/catalog-classify.ts'
import type { CandidateRecord } from '../scripts/catalog-lib.ts'

const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T
const candidates = read<{ candidates: CandidateRecord[] }>('fixtures/catalog-labels/candidates.json').candidates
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

describe('hand labels vs the current filter', () => {
  it('every label has an http(s) source and a qid in the candidates file', () => {
    expect(labelProblems(labels, candidates)).toEqual([])
  })
  it('has both splits, roughly balanced', () => {
    const holdout = labels.filter((l) => l.split === 'holdout').length
    expect(holdout).toBeGreaterThan(labels.length * 0.4)
    expect(holdout).toBeLessThan(labels.length * 0.6)
  })
  it('reports precision and recall on each split', () => {
    for (const split of ['tune', 'holdout'] as const) {
      const s = scoreSplit(labels, candidates, split)
      process.stdout.write(`${formatScore(split, s)}\n`)
      expect(s.n).toBeGreaterThan(0)
    }
  })
})

describe('explainDecision', () => {
  it.each([
    ['Foo is a musical.', false],
    ['Foo is an opera in three acts.', true],
    ['Foo is a work.', false],
    ['It is an opera and also a musical.', true],
    [undefined, true],
  ])('agrees with classifyShow for %s', (text, excluded) => {
    const r = explainDecision(text, excluded, 'Bar')
    expect(r.decision).toBe(classifyShow(text, excluded, 'Bar'))
    expect(r.reason).not.toBe('')
  })
  it('every candidate record agrees with the classifier decision it recorded', () => {
    for (const c of candidates) expect(c.kept).toBe(c.decision.endsWith('keep'))
  })
})
