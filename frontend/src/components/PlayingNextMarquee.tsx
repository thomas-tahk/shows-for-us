import { Link } from 'react-router-dom'
import { flagships } from '../data/catalog'
import { formatLocalDate, formatLocalTime } from '../data/events'
import { useNextEvents } from '../data/useNextEvents'

const slugs = flagships.map(f => f.slug)
const titleOf = (slug: string) => flagships.find(f => f.slug === slug)?.title ?? slug

/** "Playing next": a swipeable strip of each flagship's soonest date. Renders nothing when there is none. */
export default function PlayingNextMarquee() {
  const events = useNextEvents(slugs)
  if (events === null) return <div aria-hidden="true" className="mt-8 h-[8.5rem]" />
  if (events.length === 0) return null

  return (
    <section aria-labelledby="playing-next-h" className="mt-8">
      <h2 id="playing-next-h" className="text-xl font-bold text-white">Playing next</h2>
      <ul className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-3">
        {events.map(e => (
          <li key={e.slug} className="w-64 shrink-0 snap-start">
            <Link
              to={`/show/${e.slug}`}
              className="flex h-full min-h-14 flex-col rounded-xl border border-neutral-800 bg-neutral-900 p-4 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <span className="font-heading text-lg font-bold text-amber-400">{titleOf(e.slug)}</span>
              <span className="mt-1 text-sm text-neutral-100">
                {formatLocalDate(e.date)}{e.time ? ` · ${formatLocalTime(e.time)}` : ''}
              </span>
              <span className="text-sm text-neutral-300">
                {[e.venue, [e.city, e.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
