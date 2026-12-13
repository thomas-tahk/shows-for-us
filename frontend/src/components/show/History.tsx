import type { HistoryParagraph } from '../../data/writeup'
import { sourceLabel } from '../../data/sourceLabel'
import Section from './Section'

const link = 'text-amber-400 underline [@media(hover:hover)]:hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400'

function Chapter({ chapter }: { chapter: HistoryParagraph }) {
  return (
    <article className="border-t border-neutral-700 py-5 first:border-t-0 first:pt-0 last:pb-0">
      <h3 className="font-heading text-xl font-bold text-white">{chapter.chapter}</h3>
      {chapter.years && (
        <p data-testid="chapter-years" className="mt-1 text-sm font-semibold text-neutral-300">{chapter.years}</p>
      )}
      <p className="mt-2 max-w-prose text-lg leading-relaxed text-neutral-100">{chapter.text}</p>
      <p className="mt-2 break-words text-sm text-neutral-300">
        Source:{' '}
        <a className={link} href={chapter.source} rel="noopener noreferrer">{sourceLabel(chapter.source)}</a>
      </p>
    </article>
  )
}

export default function History({ paragraphs }: { paragraphs: HistoryParagraph[] }) {
  if (paragraphs.length === 0) return null
  return (
    <Section id="history-h" title="History">
      {paragraphs.map(p => (
        <Chapter key={p.chapter} chapter={p} />
      ))}
    </Section>
  )
}
