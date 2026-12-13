import { useEffect, useRef } from 'react'

const SPEED = 0.25

/** Moves the ref'd layer down a quarter as fast as the page scrolls. Does nothing under prefers-reduced-motion. */
export function useParallax<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const layer = ref.current
    const quiet = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!layer) return
    let frame = 0
    const apply = () => {
      frame = 0
      const y = quiet.matches ? 0 : Math.min(window.scrollY, layer.parentElement?.offsetHeight ?? 0) * SPEED
      layer.style.transform = quiet.matches ? '' : `translate3d(0, ${y}px, 0)`
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(apply)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    quiet.addEventListener('change', apply)
    apply()
    return () => {
      window.removeEventListener('scroll', onScroll)
      quiet.removeEventListener('change', apply)
      cancelAnimationFrame(frame)
    }
  }, [])
  return ref
}
