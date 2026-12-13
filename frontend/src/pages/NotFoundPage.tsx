import { Link } from 'react-router-dom'

type What = 'page' | 'show' | 'person'

const COPY: Record<What, { title: string; body: string }> = {
  page: { title: 'Page not found', body: "That address doesn't lead anywhere on this site." },
  show: { title: 'Show not found', body: "We don't have a page for that show yet." },
  person: { title: 'No page for this person yet', body: 'We only have pages for people credited on shows here.' },
}

export default function NotFoundPage({ what = 'page' }: { what?: What }) {
  const { title, body } = COPY[what]
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold text-white">{title}</h1>
      <p className="mt-2 text-neutral-300">{body}</p>
      <Link
        to="/"
        className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-amber-400 px-5 font-semibold text-neutral-950 hover:bg-amber-300"
      >
        Back to all shows
      </Link>
    </main>
  )
}
