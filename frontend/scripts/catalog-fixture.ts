// Usage (from frontend/): npm run labels:fixture
// Rebuilds fixtures/catalog-labels/candidates.json (compact, labelled qids only) from a fresh
// data/catalog-candidates.json (gitignored; written by `npm run pull:catalog`). Fails if a label's qid is missing.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { LabelEntry } from './catalog-labels.ts'
import type { CandidateRecord } from './catalog-lib.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const labels = JSON.parse(await readFile(join(root, 'data/catalog-labels.json'), 'utf8')) as LabelEntry[]
const all = JSON.parse(await readFile(join(root, 'data/catalog-candidates.json'), 'utf8')) as { meta: unknown; candidates: CandidateRecord[] }
const byQid = new Map(all.candidates.map((c) => [c.qid, c]))
const missing = labels.filter((l) => !byQid.has(l.qid)).map((l) => `${l.qid} ${l.title}`)
if (missing.length) throw new Error(`labels missing from data/catalog-candidates.json: ${missing.join('; ')}`)
const out = { meta: all.meta, candidates: labels.map((l) => byQid.get(l.qid) as CandidateRecord) }
await mkdir(join(root, 'fixtures/catalog-labels'), { recursive: true })
await writeFile(join(root, 'fixtures/catalog-labels/candidates.json'), JSON.stringify(out) + '\n')
console.log(`wrote fixtures/catalog-labels/candidates.json: ${out.candidates.length} records`)
