import { load } from 'js-yaml'
import { parseCuratedPerson, type CuratedSentence } from './curatedPerson'

// Resolved at build time by Vite, like loadWriteups.ts. `npm test` is the gate (schema and
// index check); the build only catches schema errors once a page imports this loader.
// The people index is not bundled here (1000+ entries); tests check file names against it.
const files = import.meta.glob('/content/people/*.yaml', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const byQid = new Map<string, CuratedSentence[]>()
for (const [path, raw] of Object.entries(files)) {
  const qid = path.replace(/^.*\//, '').replace(/\.yaml$/, '')
  const result = parseCuratedPerson(load(raw), qid)
  if (!result.ok) throw new Error(`${path}: ${result.errors.join('; ')}`)
  byQid.set(qid, result.value.sentences)
}

/** Curated, sourced sentences for a person; empty when none are written. */
export function getCuratedSentences(qid: string): CuratedSentence[] {
  return byQid.get(qid) ?? []
}
