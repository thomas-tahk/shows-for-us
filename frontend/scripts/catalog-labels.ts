// Hand labels for measuring the musical filter. Labels live in data/catalog-labels.json; the inputs the
// classifier needs for each labelled title live in fixtures/catalog-labels/candidates.json (built by
// `npm run labels:fixture` from the gitignored data/catalog-candidates.json).
import { classifyShow } from './catalog-classify.ts'
import type { CandidateRecord } from './catalog-lib.ts'

/** What the fixture stores per labelled title: exactly the inputs classifyShow reads. */
export type FixtureRecord = Pick<CandidateRecord, 'qid' | 'title' | 'enwiki' | 'excludedByClass' | 'extract'>

/** Runs the current classifier on the stored inputs, so the score always reflects classify code as it is now. */
export function keptByFilter(records: FixtureRecord[]): { qid: string; kept: boolean }[] {
  return records.map((r) => ({ qid: r.qid, kept: classifyShow(r.extract, r.excludedByClass, r.enwiki).endsWith('keep') }))
}

// Convention: musical = stage musical (incl. musical comedy, Victorian burlesque, jukebox); opera = opera,
// operetta, zarzuela, singspiel, oratorio and similar sung-through classical forms; other = ballet, revue,
// film, play, song, person, concert piece.
export type Label = 'musical' | 'opera' | 'other'
export type Split = 'tune' | 'holdout'

export interface LabelEntry {
  qid: string
  title: string
  label: Label
  /** Page the label was read from (article body or another real source), not the intro sentence. */
  source: string
  split: Split
}

export interface SplitScore {
  n: number
  truePositive: number
  falsePositive: number
  falseNegative: number
  precision: number | null
  recall: number | null
}

const LABELS: Label[] = ['musical', 'opera', 'other']
const SPLITS: Split[] = ['tune', 'holdout']

/** Problems that make a label file unusable: bad source, unknown qid, bad enum, duplicate qid. */
export function labelProblems(labels: LabelEntry[], candidates: Pick<CandidateRecord, 'qid'>[]): string[] {
  const known = new Set(candidates.map((c) => c.qid))
  const seen = new Set<string>()
  const problems: string[] = []
  for (const l of labels) {
    if (!/^https?:\/\/\S+$/.test(l.source ?? '')) problems.push(`${l.qid} ${l.title}: source is not an http(s) URL`)
    if (!known.has(l.qid)) problems.push(`${l.qid} ${l.title}: qid not in candidates file`)
    if (!LABELS.includes(l.label)) problems.push(`${l.qid} ${l.title}: label "${l.label}" not one of ${LABELS.join('|')}`)
    if (!SPLITS.includes(l.split)) problems.push(`${l.qid} ${l.title}: split "${l.split}" not one of ${SPLITS.join('|')}`)
    if (seen.has(l.qid)) problems.push(`${l.qid} ${l.title}: duplicate qid`)
    seen.add(l.qid)
  }
  return problems
}

const ratio = (num: number, den: number) => (den === 0 ? null : num / den)

/** Positive = labelled "musical". Predicted positive = the filter kept it. */
export function scoreSplit(labels: LabelEntry[], candidates: Pick<CandidateRecord, 'qid' | 'kept'>[], split: Split): SplitScore {
  const kept = new Map(candidates.map((c) => [c.qid, c.kept]))
  const rows = labels.filter((l) => l.split === split && kept.has(l.qid))
  const count = (want: boolean, got: boolean) => rows.filter((l) => (l.label === 'musical') === want && kept.get(l.qid) === got).length
  const [truePositive, falsePositive, falseNegative] = [count(true, true), count(false, true), count(true, false)]
  return { n: rows.length, truePositive, falsePositive, falseNegative, precision: ratio(truePositive, truePositive + falsePositive), recall: ratio(truePositive, truePositive + falseNegative) }
}

export const formatScore = (split: string, s: SplitScore) =>
  `${split}: n=${s.n} precision=${s.precision?.toFixed(3) ?? 'n/a'} recall=${s.recall?.toFixed(3) ?? 'n/a'} (tp=${s.truePositive} fp=${s.falsePositive} fn=${s.falseNegative})`
