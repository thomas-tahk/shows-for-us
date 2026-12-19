// Musical or not? Wikidata types operas, ballets and masques as Q58483083 just like musicals,
// and its genre data is patchy both ways, so the first words of the Wikipedia intro decide
// first and the Wikidata class check (excludedByClass) is the fallback.
export type Decision = 'text-keep' | 'text-drop' | 'class-keep' | 'class-drop'

export const TEXT_WINDOW = 250
const SOFT_OPERA = /\b(rock|pop)[ -]operas?\b/gi
/** Non-musical stage forms, optional plural. Shared with the summary-sanity metric in catalog-lib.ts. */
export const FORM_WORDS = /\b(opera|opéra|operetta|opérette|ballet|oratorio|cantata|masque|zarzuela|singspiel)s?\b/i
/** "musical", or "play with music" (e.g. The Threepenny Opera). Shared likewise. */
export const MUSICAL_WORDS = /\b(musical|play with music)\b/i

/** "musical" naming a kind of piece that is not a stage musical ("musical composition", "musical comedy film"). */
export const NON_STAGE_MUSICAL = /\bmusical(?:\s+(?:comedy|drama|romance|fantasy))?\s+(?:composition|setting|piece|entertainment|sketch|farce|group|film|revue|special|number|act)s?\b/gi
/** Forms that are not stage musicals. Only the first sentence is read, since a musical's intro mentions its film adaptation later. */
export const NON_STAGE_FORMS = /\b(revue|film|dance|variety show|television|episode|serenata|cabaret)s?\b/i

/** First sentence defines a person ("X is an English composer"), not a show: occupation within a few plain words of "is a". */
export const PERSON_INTRO = /\b(?:is|was) an? (?:(?!(?:by|with|for|of|from|and|in)\b)[\w-]+ ){0,4}(?:composer|lyricist|librettist|playwright|writer|musician|songwriter|singer|actor|actress|conductor)\b/i

/** The show calls itself a musical revue or musical film, so a later "the musical" does not make it a stage musical. */
export const SELF_DESCRIBED_REVUE = /\b(?:is|was) an? (?:[\w-]+ ){0,2}musical (?:comedy |drama )?(?:revue|film)\b/i

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Removes the show's own title (minus a "(disambiguation)" suffix), whole words only, so "The Threepenny Opera" doesn't read as an opera. */
function withoutTitle(head: string, title: string | undefined): string {
  const bare = (title ?? '').replace(/\s*\([^)]*\)\s*$/, '').trim()
  return bare ? head.replace(new RegExp(`(?<!\\w)${escapeRegex(bare)}(?!\\w)`, 'gi'), ' ') : head
}

const firstSentence = (text: string) => text.split(/(?<=[a-z0-9)"])\.\s/)[0]

function textDecision(window: string): 'text-keep' | 'text-drop' | undefined {
  const text = window.replace(SOFT_OPERA, 'musical')
  const first = firstSentence(text)
  if (PERSON_INTRO.test(first) || SELF_DESCRIBED_REVUE.test(first)) return 'text-drop'
  const musical = MUSICAL_WORDS.test(text.replace(NON_STAGE_MUSICAL, ' '))
  const other = FORM_WORDS.test(text) || (!musical && NON_STAGE_FORMS.test(first))
  if (musical && !other) return 'text-keep'
  if (other && !musical) return 'text-drop'
  return undefined
}

/**
 * text-keep: says "musical", names no other form. text-drop: the reverse. Otherwise the class decides.
 * The window without the show's own title is tried first; if that is silent or mixed, the full window
 * (the title may be the only signal, e.g. "NHS the Musical").
 */
export function classifyShow(summary: string | undefined, excludedByClass: boolean, title?: string): Decision {
  const window = (summary ?? '').slice(0, TEXT_WINDOW)
  const decided = textDecision(withoutTitle(window, title)) ?? textDecision(window)
  if (decided) return decided
  return excludedByClass ? 'class-drop' : 'class-keep'
}

/** One line saying which signal decided, for the candidates file. Mirrors classifyShow; a test checks the two agree. */
export function explainDecision(summary: string | undefined, excludedByClass: boolean, title?: string): { decision: Decision; reason: string } {
  const decision = classifyShow(summary, excludedByClass, title)
  const window = (summary ?? '').slice(0, TEXT_WINDOW)
  if (decision.startsWith('text')) {
    const stripped = withoutTitle(window, title)
    const text = (textDecision(stripped) ? stripped : window).replace(SOFT_OPERA, 'musical')
    const found = text.match(new RegExp((decision === 'text-keep' ? MUSICAL_WORDS : FORM_WORDS).source, 'gi')) ?? []
    const names = [...new Set(found.map((w) => w.toLowerCase()))].join(', ')
    return { decision, reason: names ? `intro names ${names}` : 'intro describes a non-stage piece or a person' }
  }
  const mixed = MUSICAL_WORDS.test(window) || FORM_WORDS.test(window)
  return { decision, reason: `${mixed ? 'intro mixed' : 'intro silent'}; class flag ${excludedByClass ? 'set' : 'not set'}` }
}

interface Candidate {
  enwiki: string
  excludedByClass?: boolean
}

export interface Classified<T> {
  kept: T[]
  counts: Record<Decision, number>
  /** enwiki titles where the text overrode the class. */
  keptOverClass: string[]
  droppedOverClass: string[]
}

export function classifyEntries<T extends Candidate>(entries: T[], extracts: Map<string, string>): Classified<T> {
  const out: Classified<T> = { kept: [], counts: { 'text-keep': 0, 'text-drop': 0, 'class-keep': 0, 'class-drop': 0 }, keptOverClass: [], droppedOverClass: [] }
  for (const e of entries) {
    const excluded = e.excludedByClass ?? false
    const d = classifyShow(extracts.get(e.enwiki), excluded, e.enwiki)
    out.counts[d]++
    if (d.endsWith('keep')) out.kept.push(e)
    if (d === 'text-keep' && excluded) out.keptOverClass.push(e.enwiki)
    if (d === 'text-drop' && !excluded) out.droppedOverClass.push(e.enwiki)
  }
  return out
}

const EXAMPLES = 10

export function logDecisions(c: Classified<unknown>, log: (msg: string) => void): void {
  for (const [d, n] of Object.entries(c.counts)) log(`decision ${d}: ${n}`)
  log(`text-keep overriding class (${c.keptOverClass.length}), first ${EXAMPLES}: ${c.keptOverClass.slice(0, EXAMPLES).join('; ')}`)
  log(`text-drop overriding class (${c.droppedOverClass.length}), first ${EXAMPLES}: ${c.droppedOverClass.slice(0, EXAMPLES).join('; ')}`)
}
