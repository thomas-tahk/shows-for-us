import type { HistoryParagraph } from '../../data/writeup'
import { sourceLabel } from '../../data/sourceLabel'
import Section from './Section'

const link = 'text-amber-400 underline [@media(hover:hover)]:hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400'

function SourceLink({ url }: { url: string }) {
  return (
    <p className="mt-2 break-words text-sm">
      <a className={link} href={url} rel="noopener noreferrer">{sourceLabel(url)}</a>
    </p>
  )
}

function Chapter({ chapter, showSource }: { chapter: HistoryParagraph; showSource: boolean }) {
  return (
    <article className="border-t border-neutral-700 py-5 first:border-t-0 first:pt-0 last:pb-0">
      <h3 className="font-heading text-base font-semibold text-neutral-100">{chapter.chapter}</h3>
      {chapter.years && (
        <p data-testid="chapter-years" className="mt-1 text-sm font-semibold text-neutral-300">{chapter.years}</p>
      )}
      <p className="mt-2 max-w-prose text-lg leading-relaxed text-neutral-100">{chapter.text}</p>
      {showSource && <SourceLink url={chapter.source} />}
    </article>
  )
}

export default function History({ paragraphs }: { paragraphs: HistoryParagraph[] }) {
  if (paragraphs.length === 0) return null
  const shared = paragraphs.every(p => p.source === paragraphs[0].source)
  return (
    <Section id="history-h" title="History">
      {paragraphs.map(p => (
        <Chapter key={p.chapter} chapter={p} showSource={!shared} />
      ))}
      {shared && <div className="border-t border-neutral-700 pt-4"><SourceLink url={paragraphs[0].source} /></div>}
    </Section>
  )
}
