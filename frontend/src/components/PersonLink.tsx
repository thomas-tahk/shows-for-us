import { Link } from 'react-router-dom'
import { personPath } from '../data/personPath'

/** A person's name as a link to their page. Reusable wherever a Q-id and a name are known. */
export default function PersonLink({ qid, name, className = '' }: { qid: string; name: string; className?: string }) {
  return (
    <Link
      to={personPath(qid, name)}
      className={`inline-flex min-h-11 items-center rounded font-semibold text-amber-400 underline [@media(hover:hover)]:hover:no-underline focus-visible:outline-2 focus-visible:outline-amber-400 ${className}`}
    >
      {name}
    </Link>
  )
}
