import { useParams } from 'react-router-dom'
import { dataIsLive, getFlagship, getShowData } from '../data/catalog'
import { getWriteup } from '../data/loadWriteups'
import { draftNote } from '../data/writeup'
import CatalogShowPage from './CatalogShowPage'
import Creators from '../components/show/Creators'
import History from '../components/show/History'
import OriginalCast from '../components/show/OriginalCast'
import Productions from '../components/show/Productions'
import Awards from '../components/show/Awards'
import ShowLinks from '../components/show/ShowLinks'
import PlayingNext from '../components/show/PlayingNext'
import { useShowEvents } from '../data/useShowEvents'
import ShowHero, { HeroNote, TicketsJump } from '../components/show/ShowHero'
import WikipediaSummary from '../components/show/WikipediaSummary'
import WikipediaAttribution from '../components/show/WikipediaAttribution'

export default function ShowPage() {
  const { slug = '' } = useParams()
  const flagship = getFlagship(slug)
  if (!flagship) return <CatalogShowPage slug={slug} />
  return <FlagshipShowPage slug={slug} flagship={flagship} />
}

function creatorsByline(creators: { name: string; role: string }[]): string | undefined {
  const parts = creators.slice(0, 3).map(c => `${c.role.charAt(0).toUpperCase()}${c.role.slice(1)} by ${c.name}`)
  return parts.length > 0 ? parts.join(' · ') : undefined
}

function FlagshipShowPage({ slug, flagship }: { slug: string; flagship: NonNullable<ReturnType<typeof getFlagship>> }) {
  const events = useShowEvents(slug)

  const writeup = getWriteup(slug)
  const note = writeup && draftNote(writeup)
  const data = getShowData(slug)
  // Fixture-built data (meta.live false) has a fake image and placeholder summary: never show it.
  const live = dataIsLive && data !== undefined
  const officialUrl = writeup?.tickets?.official_url ?? (live ? data.links.official_site : undefined)

  return (
    <>
      <ShowHero
        title={flagship.title}
        eyebrow="Featured musical"
        byline={writeup ? creatorsByline(writeup.creators) : undefined}
        chips={writeup?.awards.slice(0, 4).map(a => `${a.name} (${a.year})`)}
        image={live && data.image ? data.image : undefined}
      >
        <TicketsJump />
        {note && <HeroNote>{note}</HeroNote>}
      </ShowHero>
    <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10 space-y-6">

      <div className="grid gap-6 md:grid-cols-2 md:items-start">
        {writeup && <Creators creators={writeup.creators} known={live ? [...data.composers, ...data.lyricists, ...data.librettists] : []} />}
        {writeup && <Awards awards={writeup.awards} />}
      </div>

      <PlayingNext state={events.state} events={events.events} runs={writeup?.runs ?? []} officialUrl={officialUrl} title={flagship.title} />

      {live && data.summary && <WikipediaSummary summary={data.summary} />}

      {writeup && (
        <>
          <History paragraphs={writeup.history} />
          <OriginalCast slug={slug} cast={writeup.original_cast} />
          <Productions productions={writeup.productions} />
        </>
      )}

      <ShowLinks
        ibdb={live ? data.links.ibdb : undefined}
        playbill={live ? data.links.playbill : undefined}
      />

      <WikipediaAttribution enwiki={flagship.enwiki} />
    </main>
    </>
  )
}
