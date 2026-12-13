// Usage (from frontend/): npm run labels:fixture
// Rebuilds fixtures/catalog-labels/candidates.json (compact; labelled qids only; the classifier's inputs:
// enwiki, excludedByClass and the first TEXT_WINDOW chars of the intro) from a fresh
// data/catalog-candidates.json (gitignored; written by `npm run pull:catalog`). Fails if a label's qid is missing.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { FixtureRecord, LabelEntry } from './catalog-labels.ts'
import type { CandidateRecord } from './catalog-lib.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const labels = JSON.parse(await readFile(join(root, 'data/catalog-labels.json'), 'utf8')) as LabelEntry[]
const all = JSON.parse(await readFile(join(root, 'data/catalog-candidates.json'), 'utf8')) as { candidates: CandidateRecord[] }
const byQid = new Map(all.candidates.map((c) => [c.qid, c]))
const missing = labels.filter((l) => !byQid.has(l.qid)).map((l) => `${l.qid} ${l.title}`)
if (missing.length) throw new Error(`labels missing from data/catalog-candidates.json: ${missing.join('; ')}`)
const pick = ({ qid, title, enwiki, excludedByClass, extract }: CandidateRecord): FixtureRecord => ({ qid, title, enwiki, excludedByClass, extract })
const meta = { count: labels.length, extract_license: 'CC BY-SA 4.0, English Wikipedia article intros (first 250 chars); see https://en.wikipedia.org/wiki/<enwiki>' }
const out = { meta, candidates: labels.map((l) => pick(byQid.get(l.qid) as CandidateRecord)) }
await mkdir(join(root, 'fixtures/catalog-labels'), { recursive: true })
await writeFile(join(root, 'fixtures/catalog-labels/candidates.json'), JSON.stringify(out) + '\n')
console.log(`wrote fixtures/catalog-labels/candidates.json: ${out.candidates.length} records`)
