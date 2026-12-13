import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { Person, PersonCredit, CreditRole } from '../data/person'
import { commonsThumbUrl } from '../data/personPath'
import { getFlagship } from '../data/catalog'
import { getCuratedSentences } from '../data/loadPeopleSummaries'
import { useCatalogIndex } from '../data/useCatalogIndex'
import { usePerson } from '../data/usePerson'
import Section from '../components/show/Section'
import NotFoundPage from './NotFoundPage'

const QID_RE = /^Q[1-9]\d*$/
const link = 'text-amber-400 underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400'
const buttonClass =
  'mt-4 inline-flex min-h-11 items-center rounded-lg bg-amber-400 px-5 font-semibold text-neutral-950 hover:bg-amber-300'

export default function PersonPage() {
  const { qid = '' } = useParams()
  if (!QID_RE.test(qid)) return <NotFoundPage what="person" />
  return <LoadedPerson qid={qid} />
}

function LoadedPerson({ qid }: { qid: string }) {
  const { state, retry } = usePerson(qid)
  if (state.status === 'missing') return <NotFoundPage what="person" />
  if (state.status === 'ok') return <PersonBody person={state.person} />
  if (state.status === 'loading') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12" aria-busy="true">
        <p role="status" className="text-neutral-300">Loading…</p>
      </main>
    )
  }
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <p role="alert" className="text-neutral-200">Couldn&apos;t load this person. Try again.</p>
      <button type="button" onClick={retry} className={buttonClass}>Try again</button>
    </main>
  )
}

function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean)
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0]?.slice(0, 2) ?? '?').toUpperCase()
}

function Photo({ person }: { person: Person }) {
  const image = person.image
  const thumb = image ? commonsThumbUrl(image.url) : null
  const [src, setSrc] = useState(thumb ?? image?.url)
  const [failed, setFailed] = useState(false)
  if (!image || failed || !src) {
    return (
      <div aria-hidden="true" className="flex h-40 w-40 shrink-0 items-center justify-center rounded-xl border border-neutral-700 bg-neutral-800 font-heading text-5xl font-bold text-amber-400">
        {initials(person.name)}
      </div>
    )
  }
  return (
    <figure className="w-40 shrink-0">
      <img
        src={src}
        alt={`Photo of ${person.name}`}
        onError={() => (src !== image.url ? setSrc(image.url) : setFailed(true))}
        className="h-40 w-40 rounded-xl bg-neutral-800 object-cover"
      />
      <figcaption className="mt-2 text-xs text-neutral-300 break-words">
        Photo by {image.author} (<a className={link} href={image.source_url} rel="noopener noreferrer">source</a>),{' '}
        {image.license_url ? <a className={link} href={image.license_url} rel="noopener noreferrer">{image.license}</a> : image.license}
      </figcaption>
    </figure>
  )
}

const ROLE_ORDER: CreditRole[] = ['composer', 'lyricist', 'librettist', 'cast']

interface ShowCredit {
  slug: string
  roles: string[]
}

function groupCredits(credits: PersonCredit[]): ShowCredit[] {
  const bySlug = new Map<string, PersonCredit[]>()
  for (const c of credits) bySlug.set(c.slug, [...(bySlug.get(c.slug) ?? []), c])
  return [...bySlug].map(([slug, list]) => ({
    slug,
    roles: [...list]
      .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))
      .map(c => (c.role === 'cast' ? (c.character ? `cast, as ${c.character}` : 'cast') : c.role)),
  }))
}

const titleFromSlug = (slug: string) => slug.replace(/-/g, ' ')

function Credits({ credits }: { credits: PersonCredit[] }) {
  const { entries, state, load } = useCatalogIndex()
  useEffect(load, [load])
  const titles = useMemo(() => new Map(entries.map(e => [e.slug, e.title])), [entries])
  const grouped = groupCredits(credits)
  if (grouped.length === 0) return null
  return (
    <Section id="credits-h" title="Credits">
      <ul className="divide-y divide-neutral-800">
        {grouped.map(c => (
          <li key={c.slug} className="py-1">
            <Link to={`/show/${c.slug}`} className={`inline-flex min-h-11 items-center text-lg font-semibold break-words ${link}`}>
              {titles.get(c.slug) ?? getFlagship(c.slug)?.title ?? titleFromSlug(c.slug)}
            </Link>
            <span className="block pb-2 text-sm text-neutral-300 first-letter:uppercase">{c.roles.join(', ')}</span>
          </li>
        ))}
      </ul>
      {state === 'failed' && <p className="mt-2 text-sm text-neutral-300">Show titles couldn&apos;t be loaded; showing addresses instead.</p>}
    </Section>
  )
}

function Summary({ qid }: { qid: string }) {
  const sentences = getCuratedSentences(qid)
  if (sentences.length === 0) return null
  return (
    <Section id="summary-h" title="About">
      <p className="leading-relaxed text-neutral-100">
        {sentences.map((s, i) => (
          <span key={i}>
            {s.text}
            <sup>
              <a className={`${link} inline-flex min-h-11 min-w-6 items-center justify-center px-1`} href={s.source} rel="noopener noreferrer" aria-label={`Source ${i + 1}`}>
                {i + 1}
              </a>
            </sup>{' '}
          </span>
        ))}
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-neutral-300">
        {sentences.map((s, i) => (
          <li key={i} className="break-all">
            <a className={link} href={s.source} rel="noopener noreferrer">{s.source}</a>
          </li>
        ))}
      </ol>
    </Section>
  )
}

function PersonBody({ person }: { person: Person }) {
  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10 space-y-6">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <Photo person={person} />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-400">Person</p>
          <h1 className="font-heading text-4xl font-extrabold leading-tight text-white break-words sm:text-5xl">{person.name}</h1>
          {person.description && <p className="mt-2 text-lg text-neutral-100">{person.description}</p>}
          <p className="mt-3 flex flex-wrap gap-x-5">
            {person.wikipedia_url && (
              <a className={`inline-flex min-h-11 items-center ${link}`} href={person.wikipedia_url} rel="noopener noreferrer">Wikipedia</a>
            )}
            <a className={`inline-flex min-h-11 items-center ${link}`} href={person.wikidata_url} rel="noopener noreferrer">Wikidata</a>
          </p>
        </div>
      </header>
      <Summary qid={person.qid} />
      <Credits credits={person.credits} />
    </main>
  )
}
