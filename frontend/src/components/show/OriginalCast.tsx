import { useEffect, useState } from 'react'
import { initialsOf, loadCastPhotos } from '../../data/castPhotos'
import type { CastCredit } from '../../data/writeup'
import Section from './Section'

function Headshot({ name, src }: { name: string; src?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span aria-hidden="true" className="grid h-14 w-14 flex-none place-items-center overflow-hidden rounded-full border-2 border-amber-400 bg-neutral-800 text-base font-bold text-white">
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" /> : initialsOf(name)}
    </span>
  )
}

export default function OriginalCast({ cast }: { cast: CastCredit[] }) {
  const [photos, setPhotos] = useState<Record<string, string>>({})
  useEffect(() => {
    const ctl = new AbortController()
    loadCastPhotos(cast.map(c => c.person), ctl.signal).then(setPhotos)
    return () => ctl.abort()
  }, [cast])
  if (cast.length === 0) return null
  return (
    <Section id="cast-h" title="Original cast">
      <ul className="grid gap-y-4 text-neutral-100">
        {cast.map(c => (
          <li key={`${c.person}-${c.role}`} data-testid="cast-row" className="flex items-center gap-3">
            <Headshot name={c.person} src={photos[c.person]} />
            <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:gap-2">
              <span className="break-words font-heading italic text-neutral-300">{c.role}</span>
              <span aria-hidden="true" className="mb-1 hidden min-w-4 flex-1 border-b-2 border-dotted border-amber-400 sm:block" />
              <span className="break-words font-semibold text-white">{c.person}</span>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}
