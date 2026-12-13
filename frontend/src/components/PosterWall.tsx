import { Link } from 'react-router-dom'
import { flagships } from '../data/catalog'
import type { Flagship } from '../data/show'

const HUES = [150, 165, 175, 185, 140, 158, 170, 145]
const hueOf = (slug: string) => HUES[[...slug].reduce((n, c) => n + c.charCodeAt(0), 0) % HUES.length]

function Poster({ show }: { show: Flagship }) {
  const hue = hueOf(show.slug)
  return (
    <Link
      to={`/show/${show.slug}`}
      aria-label={show.title}
      className="relative flex aspect-[2/3] items-end overflow-hidden rounded-xl border border-neutral-800 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
      style={{ backgroundImage: `linear-gradient(160deg, hsl(${hue} 55% 22%), hsl(${hue} 60% 9%))` }}
    >
      {show.hero_file && (
        <img src={`/heroes/${show.hero_file}`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" onError={e => e.currentTarget.remove()} />
      )}
      <span className="relative w-full bg-gradient-to-t from-black/85 to-transparent p-3 pt-8 font-heading text-lg font-bold leading-tight text-[#fbf7ea] [text-wrap:balance]">
        {show.title}
      </span>
    </Link>
  )
}

export default function PosterWall() {
  return (
    <section aria-labelledby="wall-h" className="mt-8">
      <h2 id="wall-h" className="text-xl font-bold text-white">Featured shows</h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {flagships.map(f => (
          <li key={f.slug}>
            <Poster show={f} />
          </li>
        ))}
      </ul>
    </section>
  )
}
