import { useEffect, useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const saved = new Map<string, number>()
const RESTORE_FRAMES = 30

/** Runs `fn` each frame until it returns true or frames run out (pages grow as data loads). */
function untilDone(fn: () => boolean): () => void {
  let frame = 0
  let id = 0
  const tick = () => {
    if (fn() || ++frame >= RESTORE_FRAMES) return
    id = requestAnimationFrame(tick)
  }
  tick()
  return () => cancelAnimationFrame(id)
}

/**
 * BrowserRouter is a declarative router, so `<ScrollRestoration>` (data routers only) is unavailable.
 * New navigations (PUSH/REPLACE) start at the top; back/forward (POP) restore the saved position.
 */
export default function ScrollManager() {
  const { key, hash } = useLocation()
  const type = useNavigationType()

  useEffect(() => {
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    return () => { window.history.scrollRestoration = previous }
  }, [])

  useEffect(() => {
    const onScroll = () => saved.set(key, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [key])

  useLayoutEffect(() => {
    if (type !== 'POP') {
      if (!hash) window.scrollTo(0, 0)
      return
    }
    const target = saved.get(key) ?? 0
    return untilDone(() => {
      window.scrollTo(0, target)
      return Math.abs(window.scrollY - target) < 2
    })
  }, [key, type, hash])

  return null
}
