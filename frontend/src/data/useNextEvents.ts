import { useEffect, useState } from 'react'
import type { ShowEvent } from './events'

export interface NextEvent extends ShowEvent {
  slug: string
}

/** One event per show (the soonest), in soonest-first order. Input is already soonest-first. */
export function nextPerShow(events: NextEvent[]): NextEvent[] {
  const seen = new Set<string>()
  return events.filter(e => (seen.has(e.slug) ? false : (seen.add(e.slug), true)))
}

/** Next date for each of `slugs`. Any failure or an empty answer is an empty list: the marquee hides. */
/** Returns null while loading. */
export function useNextEvents(slugs: string[]): NextEvent[] | null {
  const [events, setEvents] = useState<NextEvent[] | null>(null)
  const key = slugs.join(',')

  useEffect(() => {
    const ctrl = new AbortController()
    fetch(`/api/events?slugs=${encodeURIComponent(key)}`, { signal: ctrl.signal })
      .then(async res => {
        if (!res.ok) throw new Error(`events ${res.status}`)
        const body = (await res.json()) as { events?: unknown } | null
        if (!body || !Array.isArray(body.events)) throw new Error('bad body')
        setEvents(nextPerShow(body.events as NextEvent[]))
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setEvents([])
      })
    return () => ctrl.abort()
  }, [key])

  return events
}
