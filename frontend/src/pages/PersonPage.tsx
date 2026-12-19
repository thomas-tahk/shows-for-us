import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { Person, PersonCredit } from '../data/person'
import { ROLE_ORDER, rolesLine } from '../data/personRoles'
import { initialsOf, thumbUrl } from '../data/castPhotos'
import { getFlagship } from '../data/catalog'
import { sourceLabel } from '../data/sourceLabel'
import { getCuratedSentences } from '../data/loadPeopleSummaries'
import { useCatalogIndex } from '../data/useCatalogIndex'
import { usePerson } from '../data/usePerson'
import ShowHero, { HeroSkeleton } from '../components/show/ShowHero'
import PhotoCredit from '../components/PhotoCredit'
import Section from '../components/show/Section'
import NotFoundPage from './NotFoundPage'

const QID_RE = /^Q[1-9]\d*$/
const link = 'text-amber-400 underline [@media(hover:hover)]:hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400'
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
      <>
        <HeroSkeleton compact />
        <main className="mx-auto max-w-4xl px-4 py-6" aria-busy="true">
          <p role="status" className="sr-only">Loading…</p>
        </main>
      </>
    )
  }
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-bold text-white">Couldn&apos;t load this page</h1>
      <p role="alert" className="mt-2 text-neutral-300">Check your connection and try again.</p>
      <button type="button" onClick={retry} className={buttonClass}>Try again</button>
    </main>
  )
}

const heroLink = 'text-[var(--hero-brass)] underline'

/** The portrait's source: a ~400px thumbnail, then the original if that fails, then none (initials). */
function usePersonPhoto(person: Person) {
  const image = person.image
  const [src, setSrc] = useState<string | null>(image ? thumbUrl(image.url, 400) : null)
  const onError = () => setSrc(current => (image && current !== image.url ? image.url : null))
  return { image, src: image ? src : null, onError }
}

type PersonPhoto = ReturnType<typeof usePersonPhoto>

const frame = 'h-40 w-40 rounded-2xl border-2 border-[var(--hero-brass)] sm:h-64 sm:w-64'

function Portrait({ photo, name }: { photo: PersonPhoto; name: string }) {
  if (!photo.src) {
    return (
      <div aria-hidden="true" className={`mb-5 flex items-center justify-center bg-black/30 font-heading text-5xl font-bold text-[var(--hero-brass)] sm:mb-0 sm:text-7xl ${frame}`}>
        {initialsOf(name)}
      </div>
    )
  }
  return (
    <img
      src={photo.src}
      alt={`Photo of ${name}`}
      onError={photo.onError}
      className={`mb-5 bg-[var(--hero-deep)] object-cover shadow-2xl shadow-black/60 sm:mb-0 ${frame}`}
    />
  )
}

function PersonPhotoCredit({ photo }: { photo: PersonPhoto }) {
  if (!photo.image || !photo.src) return null
  return <PhotoCredit image={photo.image} linkClass={heroLink} className="mt-6" />
}

interface ShowCredit {
  slug: string
  roles: string
}

function groupCredits(credits: PersonCredit[]): ShowCredit[] {
  const bySlug = new Map<string, PersonCredit[]>()
  for (const c of credits) bySlug.set(c.slug, [...(bySlug.get(c.slug) ?? []), c])
  return [...bySlug].map(([slug, list]) => {
    const sorted = [...list].sort((x, y) => ROLE_ORDER.indexOf(x.role) - ROLE_ORDER.indexOf(y.role))
    const made = sorted.filter(c => c.role !== 'cast').map(c => c.role)
    const cast = sorted.find(c => c.role === 'cast')
    const head = made.length > 0 ? [`${made[0][0].toUpperCase()}${made[0].slice(1)}`, ...made.slice(1)].join(', ') : ''
    const played = cast ? (cast.character ? `played ${cast.character}` : 'in the cast') : ''
    return { slug, roles: [head, played].filter(Boolean).join(' · ') }
  })
}

const titleFromSlug = (slug: string) => slug.replace(/-/g, ' ').replace(/\b\p{L}/gu, c => c.toUpperCase())

function CreditTitle({ slug, title, pending }: { slug: string; title?: string; pending: boolean }) {
  const text = title ?? titleFromSlug(slug)
  // No catalogue entry once the index is loaded: no page to open, so no link styling.
  if (!title && !pending) return <span className="flex min-h-11 items-center text-lg font-semibold text-neutral-100 break-words">{text}</span>
  return (
    <Link to={`/show/${slug}`} className={`inline-flex min-h-11 items-center text-lg font-semibold break-words ${link}`}>
      {text}
    </Link>
  )
}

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
            <CreditTitle slug={c.slug} title={titles.get(c.slug) ?? getFlagship(c.slug)?.title} pending={state !== 'ready'} />
            <span className="block pb-2 text-sm text-neutral-300">{c.roles}</span>
          </li>
        ))}
      </ul>
      {state === 'failed' && <p className="mt-2 text-sm text-neutral-300">Show names didn&apos;t load.</p>}
    </Section>
  )
}

export function Summary({ qid }: { qid: string }) {
  const sentences = getCuratedSentences(qid)
  if (sentences.length === 0) return null
  const sharedSource = sentences.every(s => s.source === sentences[0].source)
  return (
    <Section id="summary-h" title="About">
      <p className="leading-relaxed text-neutral-100">
        {sentences.map((s, i) => (
          <span key={i}>
            {s.text}
            {!sharedSource && <sup>
              <a className={`${link} relative px-1 after:absolute after:-inset-x-2 after:-inset-y-3 after:content-['']`} href={s.source} rel="noopener noreferrer" aria-label={`Source ${i + 1}`}>
                {i + 1}
              </a>
            </sup>}{' '}
          </span>
        ))}
      </p>
      {sharedSource ? (
        <p className="mt-3 text-sm text-neutral-300">
          <a className={link} href={sentences[0].source} rel="noopener noreferrer">{sourceLabel(sentences[0].source)}</a>
        </p>
      ) : (
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-neutral-300">
        {sentences.map((s, i) => (
          <li key={i} className="break-words">
            <a className={link} href={s.source} rel="noopener noreferrer">{sourceLabel(s.source)}</a>
          </li>
        ))}
      </ol>
      )}
    </Section>
  )
}

export function PersonBody({ person }: { person: Person }) {
  const photo = usePersonPhoto(person)
  return (
    <>
      <ShowHero compact title={person.name} eyebrow={rolesLine(person.credits)} subtitle={person.description ?? undefined} lead={<Portrait photo={photo} name={person.name} />} credit={<PersonPhotoCredit photo={photo} />}>
        <p className="mt-3 flex flex-wrap gap-x-5">
          {person.wikipedia_url && (
            <a className={`inline-flex min-h-11 items-center ${heroLink}`} href={person.wikipedia_url} rel="noopener noreferrer">Wikipedia</a>
          )}
          <a className={`inline-flex min-h-11 items-center ${heroLink}`} href={person.wikidata_url} rel="noopener noreferrer">Wikidata</a>
        </p>
      </ShowHero>
      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10 space-y-6">
        <Summary qid={person.qid} />
        <Credits credits={person.credits} />
      </main>
    </>
  )
}
