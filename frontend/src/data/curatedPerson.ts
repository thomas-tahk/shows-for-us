// Schema + validator for curated person summaries in content/people/<qid>.yaml.
// Every sentence carries a `source` URL; the curator attests they opened each one.
import { isBannedSource } from './bannedSources'

export interface CuratedSentence {
  text: string
  source: string
}

export interface CuratedPerson {
  /** Wikidata Q-id; equals the file name. */
  qid: string
  sentences: CuratedSentence[]
  sources_opened: true
}

export type CuratedPersonResult = { ok: true; value: CuratedPerson } | { ok: false; errors: string[] }

const QID_RE = /^Q[1-9]\d*$/
const URL_RE = /^https?:\/\/[^\s/]+\.[^\s]+$/
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function canParse(url: string): boolean {
  try {
    return Boolean(new URL(url))
  } catch {
    return false
  }
}

function checkSentence(item: unknown, path: string, errors: string[]): CuratedSentence {
  if (!isObj(item)) {
    errors.push(`${path}: must be an object`)
    return { text: '', source: '' }
  }
  for (const k of Object.keys(item)) if (k !== 'text' && k !== 'source') errors.push(`${path}.${k}: unknown key`)
  const { text, source } = item
  if (typeof text !== 'string' || text.trim() === '') errors.push(`${path}.text: required non-empty string`)
  if (typeof source !== 'string' || source.trim() === '') errors.push(`${path}.source: required non-empty string`)
  else if (!URL_RE.test(source)) errors.push(`${path}.source: must be an http(s) URL`)
  else if (!canParse(source)) errors.push(`${path}.source: not a parseable URL`)
  else if (isBannedSource(source)) errors.push(`${path}.source: banned domain (IBDB/Playbill/BroadwayWorld are link-only)`)
  return { text: typeof text === 'string' ? text : '', source: typeof source === 'string' ? source : '' }
}

/**
 * `qid` is the file name. `knownQids` is the people index; omit it only where the index
 * is not available (the runtime loader), the test suite always passes it.
 */
export function parseCuratedPerson(input: unknown, qid: string, knownQids?: ReadonlySet<string>): CuratedPersonResult {
  const errors: string[] = []
  if (!QID_RE.test(qid)) errors.push(`qid: "${qid}" is not a Q-id`)
  else if (knownQids && !knownQids.has(qid)) errors.push(`qid: ${qid} is not in the people index`)
  if (!isObj(input)) return { ok: false, errors: [...errors, 'root: must be a mapping'] }

  for (const k of Object.keys(input)) if (k !== 'sentences' && k !== 'sources_opened') errors.push(`${k}: unknown key`)
  if (input.sources_opened !== true) errors.push('sources_opened: must be true (curator opened every source)')
  const raw = input.sentences
  if (!Array.isArray(raw) || raw.length === 0) errors.push('sentences: required non-empty array')
  const sentences = Array.isArray(raw) ? raw.map((s, i) => checkSentence(s, `sentences[${i}]`, errors)) : []

  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, value: { qid, sentences, sources_opened: true } }
}
