import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getCuratedSentences } from '../data/loadPeopleSummaries'
import type { CuratedSentence } from '../data/curatedPerson'
import { initialsOf, thumbUrl } from '../data/castPhotos'
import { fetchPerson } from '../data/person'
import type { ShowImage } from '../data/show'
import { sourceLabel } from '../data/sourceLabel'
import { knownFor, loadPersonSummary, type PersonSummary } from '../data/personSummary'
import { useCatalogIndex } from '../data/useCatalogIndex'

const OPEN_DELAY_MS = 150
const CLOSE_DELAY_MS = 200
const linkClass = 'text-amber-400 underline [@media(hover:hover)]:hover:no-underline'

function useOpenState() {
  const [open, setOpen] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const schedule = useCallback((next: boolean, delay: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(next), delay)
  }, [])
  const set = useCallback((next: boolean) => {
    window.clearTimeout(timer.current)
    setOpen(next)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return { open, schedule, set }
}

/** undefined while loading; null when nothing could be fetched. */
function usePersonSummary(qid: string | null): PersonSummary | null | undefined {
  const [result, setResult] = useState<{ qid: string; summary: PersonSummary | null }>()
  useEffect(() => {
    if (!qid) return
    let live = true
    loadPersonSummary(qid).then(summary => live && setResult({ qid, summary }))
    return () => {
      live = false
    }
  }, [qid])
  return result?.qid === qid ? result.summary : undefined
}

const bubbleLink = 'text-[var(--hero-brass)] underline [@media(hover:hover)]:hover:no-underline'

/** undefined while loading; null when the person has no shard entry or it failed. */
function usePersonPhoto(qid: string): ShowImage | null | undefined {
  const [result, setResult] = useState<{ qid: string; image: ShowImage | null }>()
  useEffect(() => {
    let live = true
    fetchPerson(qid)
      .then(p => p?.image ?? null)
      .catch(() => null)
      .then(image => live && setResult({ qid, image }))
    return () => {
      live = false
    }
  }, [qid])
  return result?.qid === qid ? result.image : undefined
}

function BubblePhoto({ name, image }: { name: string; image: ShowImage | null | undefined }) {
  const [failed, setFailed] = useState(false)
  const box = 'h-16 w-16 shrink-0 rounded-lg border-2 border-[var(--hero-brass)]'
  if (!image || failed) {
    return (
      <div aria-hidden="true" className={`flex items-center justify-center bg-black/30 font-heading text-xl font-bold text-[var(--hero-brass)] ${box}`}>
        {initialsOf(name)}
      </div>
    )
  }
  return <img src={thumbUrl(image.url, 160)} alt={`Photo of ${name}`} onError={() => setFailed(true)} className={`bg-[var(--hero-emerald)] object-cover ${box}`} />
}

function Sentences({ sentences }: { sentences: CuratedSentence[] }) {
  return (
    <ul className="mt-3 space-y-2 text-sm leading-relaxed">
      {sentences.map((s, i) => (
        <li key={i} className="break-words">
          {s.text}{' '}
          <a className={`${bubbleLink} text-xs`} href={s.source} rel="noopener noreferrer">{sourceLabel(s.source)}</a>
        </li>
      ))}
    </ul>
  )
}

function WikipediaFallback({ info }: { info: PersonSummary }) {
  if (!info.extract) return null
  return (
    <div className="mt-3 text-sm leading-relaxed">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--hero-brass)]">From Wikipedia</p>
      <p className="mt-1">{info.extract}</p>
      <p className="mt-1 text-xs text-[var(--hero-ink-soft)]">
        <a className={bubbleLink} href={info.pageUrl} rel="noopener noreferrer">{sourceLabel(info.pageUrl)}</a>,{' '}
        <a className={bubbleLink} href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener noreferrer">CC BY-SA 4.0</a>
      </p>
    </div>
  )
}

function CardBody({ name, qid, to }: { name: string; qid: string; to: string }) {
  const curated = getCuratedSentences(qid)
  const hasCurated = curated.length > 0
  const image = usePersonPhoto(qid)
  const summary = usePersonSummary(hasCurated ? null : qid)
  const catalog = useCatalogIndex()
  const { load } = catalog
  useEffect(load, [load])
  const shows = knownFor(catalog.entries, name)
  const info = summary ?? null

  return (
    <>
      <div className="flex gap-3">
        <BubblePhoto name={name} image={image} />
        <div className="min-w-0">
          <p className="font-heading text-lg font-bold leading-tight break-words">{name}</p>
          {info?.description && !hasCurated && <p className="text-sm text-[var(--hero-ink-soft)] break-words">{info.description}</p>}
          {image && (
            <p className="mt-1 text-xs text-[var(--hero-ink-soft)] break-words">
              Photo by {image.author} (<a className={bubbleLink} href={image.source_url} rel="noopener noreferrer">source</a>), {image.license}
            </p>
          )}
        </div>
      </div>
      {hasCurated && <Sentences sentences={curated} />}
      {!hasCurated && summary === undefined && <p className="mt-3 text-sm">Loading…</p>}
      {!hasCurated && info && <WikipediaFallback info={info} />}
      {shows.length > 0 && (
        <p className="mt-3 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--hero-ink-soft)]">Known for </span>
          {shows.map((s, i) => (
            <span key={s.slug}>
              {i > 0 && ', '}
              <Link className={bubbleLink} to={`/show/${s.slug}`}>{s.title}</Link>
              {s.year && <span className="text-[var(--hero-ink-soft)]"> ({s.year})</span>}
            </span>
          ))}
        </p>
      )}
      <Link to={to} className={`mt-3 inline-flex min-h-11 items-center font-semibold ${bubbleLink}`}>Full page</Link>
    </>
  )
}

/** Keeps the card inside the viewport horizontally (desktop popover; phones use a bottom sheet). */
function useClampToViewport(open: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !open) return
    el.style.transform = ''
    const { left, right } = el.getBoundingClientRect()
    const margin = 8
    const shift = right > window.innerWidth - margin ? window.innerWidth - margin - right : left < margin ? margin - left : 0
    if (shift !== 0) el.style.transform = `translateX(${shift}px)`
  })
  return ref
}

/** True for keyboard focus (:focus-visible); engines that can't answer count as keyboard. */
function isKeyboardFocus(el: Element): boolean {
  try {
    return el.matches(':focus-visible')
  } catch {
    return true
  }
}

interface Props {
  name: string
  qid: string
  /** In-site path the name links to (a normal link, never blocked by the card). */
  to: string
  className?: string
}

/**
 * A person's name that opens a summary card on hover, keyboard focus, or (touch) a tap.
 * The card is absolutely positioned: opening it never moves page content.
 * Data is fetched in the browser on first open; if that fails the card shows the name only.
 */
export default function PersonHoverCard({ name, qid, to, className = '' }: Props) {
  const { open, schedule, set } = useOpenState()
  const wrapper = useRef<HTMLSpanElement>(null)
  const cardRef = useClampToViewport(open)
  const cardId = useId()
  const triggerRef = useRef<HTMLAnchorElement | null>(null)
  const suppressFocus = useRef(false)
  const closeAndRefocus = useCallback(() => {
    set(false)
    const trigger = triggerRef.current
    if (!trigger || document.activeElement === trigger) return
    suppressFocus.current = true // refocusing must not reopen the card
    trigger.focus()
    suppressFocus.current = false
  }, [set])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeAndRefocus()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, closeAndRefocus])
  const focusedAt = useRef(0)
  // A tap focuses (opens) and then clicks: that click must not toggle the card shut again.
  const toggle = () => {
    if (open && Date.now() - focusedAt.current < 500) return
    set(!open)
  }
  const triggerClass = `inline-flex min-h-11 items-center rounded font-semibold focus-visible:outline-2 focus-visible:outline-amber-400 ${className}`

  return (
    <span
      ref={wrapper}
      className="relative inline-block"
      onPointerEnter={e => e.pointerType === 'mouse' && schedule(true, OPEN_DELAY_MS)}
      onPointerLeave={e => e.pointerType === 'mouse' && schedule(false, CLOSE_DELAY_MS)}
      onFocus={e => {
        if (suppressFocus.current) return
        // A pointer press on the name must navigate, not open a sheet over it: only keyboard focus opens the card.
        if (e.target === triggerRef.current && !isKeyboardFocus(e.target)) return
        focusedAt.current = Date.now()
        set(true)
      }}
      onBlur={e => {
        if (!wrapper.current?.contains(e.relatedTarget as Node | null)) set(false)
      }}
    >
      <>
          <Link
            ref={triggerRef}
            className={`${triggerClass} ${linkClass}`}
            to={to}
            aria-describedby={open ? cardId : undefined}
          >
            {name}
          </Link>
          <button
            type="button"
            aria-label={`About ${name}`}
            aria-expanded={open}
            aria-controls={open ? cardId : undefined}
            onClick={toggle}
            className="hidden min-h-11 min-w-11 items-center justify-center text-amber-400 [@media(hover:none)]:inline-flex"
          >
            <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full border border-amber-400 text-xs font-bold">i</span>
          </button>
      </>
      {open && (
        <div
          ref={cardRef}
          id={cardId}
          role="group"
          aria-label={`About ${name}`}
          className="fixed inset-x-3 bottom-3 z-30 max-h-[70vh] overflow-y-auto rounded-xl border-2 border-[var(--hero-brass)] bg-[var(--hero-deep)] p-4 text-left font-normal text-[var(--hero-ink)] shadow-2xl shadow-black sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-1 sm:w-80"
        >
          <CardBody name={name} qid={qid} to={to} />
          <button
            type="button"
            onClick={closeAndRefocus}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-lg border-2 border-[var(--hero-brass)] font-semibold text-[var(--hero-brass)] sm:hidden"
          >
            Close
          </button>
        </div>
      )}
    </span>
  )
}
