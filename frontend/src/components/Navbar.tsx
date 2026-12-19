import { Link } from 'react-router-dom'
import ThemeToggle from './ThemeToggle'

export default function Navbar() {
  return (
    <header data-testid="site-nav" className="stage relative border-b-2 border-amber-400 bg-neutral-900">
      <nav aria-label="Main" className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2 sm:px-6">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 font-display text-xl tracking-wide text-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 sm:text-2xl"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 shrink-0" fill="currentColor">
            <path d="m10 1 2.4 5.6 6.1.5-4.6 4 1.4 5.9L10 13.9 4.7 17l1.4-5.9-4.6-4 6.1-.5L10 1Z" />
          </svg>
          Shows For Us
        </Link>
        <ThemeToggle />
      </nav>
    </header>
  )
}
