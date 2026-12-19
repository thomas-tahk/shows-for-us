export default function Footer() {
  const link = 'text-amber-400 underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400'
  return (
    <footer
      data-testid="site-footer"
      className="stage mt-10 border-t-2 border-amber-400 bg-neutral-900 px-4 py-8 text-sm leading-relaxed text-neutral-300 break-words"
    >
      <div className="mx-auto max-w-3xl space-y-3">
        <p className="font-display text-lg tracking-wide text-amber-400">Shows For Us</p>
        <p>
          Show facts come from{' '}
          <a href="https://www.wikidata.org" className={link}>Wikidata</a> (CC0).
          Descriptions come from <span>Wikipedia</span>, whose text is available under{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" className={link}>
            CC BY-SA 4.0
          </a>
          . Where a page uses Wikipedia text it says so and links the article.
        </p>
        <p>
          Live dates come from Ticketmaster&apos;s Discovery API. They are fetched when you open a
          page and are not stored by this site. We don&apos;t sell tickets; links go to the sellers.
        </p>
      </div>
    </footer>
  )
}
