import { useState, type MouseEvent, type ReactNode } from 'react'
import type { ShowImage as Img } from '../../data/show'
import ShowImage from './ShowImage'
import { useParallax } from './useParallax'

const SPOTLIGHT =
  'radial-gradient(ellipse 55% 55% at 72% 42%, color-mix(in srgb, var(--hero-brass) 55%, transparent), transparent 70%), ' +
  'radial-gradient(ellipse 90% 60% at 10% 90%, var(--hero-emerald), transparent 70%)'
function Credit({ image }: { image: Img }) {
  const link = 'text-[var(--hero-brass)] underline'
  return (
    <p className="mt-6 text-xs text-[var(--hero-ink-soft)] break-words">
      Image by {image.author} (<a className={link} href={image.source_url}>source</a>),{' '}
      {image.license_url ? <a className={link} href={image.license_url}>{image.license}</a> : image.license}
    </p>
  )
}

/**
 * Full-bleed stage: a spotlit photo (or, with no photo, a gradient spotlight), then eyebrow, title,
 * subtitle, byline and chips over a scrim that darkens only behind the text. A photo that fails to load takes its credit with it.
 */
export default function ShowHero({ title, eyebrow, subtitle, byline, chips, image, lead, compact, children }: {
  title: string
  eyebrow?: string
  subtitle?: string
  byline?: string
  chips?: string[]
  image?: Img
  /** Rendered above the eyebrow (a portrait, for a person). */
  lead?: ReactNode
  /** A short stage (a person page): no photo band on phones, a lower desktop minimum. */
  compact?: boolean
  children?: ReactNode
}) {
  const [failed, setFailed] = useState(false)
  const layer = useParallax<HTMLDivElement>()
  const photo = image && !failed ? image : undefined
  return (
    <header
      data-hero={photo ? 'photo' : 'placeholder'}
      className="relative isolate overflow-hidden bg-[var(--hero-deep)] text-[var(--hero-ink)]"
    >
      <div className={`-z-20 overflow-hidden sm:absolute sm:inset-0 ${compact ? 'hidden sm:block' : 'relative aspect-[4/3] sm:aspect-auto'}`}>
        <div ref={layer} aria-hidden={photo ? undefined : true} className="absolute inset-x-0 -top-1/3 bottom-0 will-change-transform" data-parallax>
          {photo ? (
            <ShowImage image={photo} title={title} onFail={() => setFailed(true)} />
          ) : (
            <div className="h-full w-full" style={{ backgroundImage: SPOTLIGHT, backgroundColor: 'var(--hero-deep)' }} />
          )}
        </div>
        <div aria-hidden className="hero-scrim absolute inset-0" />
      </div>
      <div className={`mx-auto flex max-w-4xl flex-col justify-end px-4 pb-8 sm:pb-12 sm:*:max-w-lg ${compact ? 'pt-8 sm:min-h-[18rem] sm:pt-16' : '-mt-[4.5rem] sm:mt-0 sm:min-h-[30rem] sm:pt-24'}`}>
        {lead}
        {eyebrow && <p className="text-sm font-bold uppercase tracking-widest text-[var(--hero-brass)]">{eyebrow}</p>}
        <h1 className="mt-1 text-4xl font-extrabold leading-tight break-words sm:text-6xl">{title}</h1>
        {subtitle && <p className="mt-3 text-lg text-[var(--hero-ink-soft)] break-words">{subtitle}</p>}
        {byline && <p className="mt-1 text-base text-[var(--hero-ink-soft)] break-words">{byline}</p>}
        {chips && chips.length > 0 && (
          <ul aria-label="Awards" className="mt-4 flex flex-wrap gap-2">
            {chips.map(c => (
              <li key={c} className="rounded-full border border-[var(--hero-brass)] bg-black/30 px-3 py-1 text-sm text-[var(--hero-brass)] break-words">
                {c}
              </li>
            ))}
          </ul>
        )}
        {children}
        {photo && <Credit image={photo} />}
      </div>
    </header>
  )
}

/** The draft / sample-data notice, readable on the hero's dark stage in either theme. */
export function HeroNote({ children }: { children: ReactNode }) {
  return (
    <p role="note" className="mt-4 rounded-lg border border-[var(--hero-brass)] bg-black/40 px-3 py-2 text-sm text-[var(--hero-ink)]">
      {children}
    </p>
  )
}

/** Hero call to action: jumps to the tickets block (#tickets) and moves focus there. */
export function TicketsJump() {
  const jump = (e: MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById('tickets')
    if (!target) return
    e.preventDefault()
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
    target.focus({ preventScroll: true })
  }
  return (
    <a
      href="#tickets"
      onClick={jump}
      className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--hero-brass)] px-6 text-base font-bold text-[var(--hero-deep)] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hero-ink)] sm:w-auto sm:self-start"
    >
      Tickets / playing near you
    </a>
  )
}
