// npm run check:sources: every source URL in content/shows and content/people must resolve (HTTP 200 after
// redirects) and its page text must contain the person's name (people) or the show title (write-ups).
// Curated text with a source must also not share a run of 7+ words with the page (own words, fresh structure).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkSources, personSources, showSources, type PageFetcher } from './check-sources-lib.ts'

const root = join(import.meta.dirname, '..')
const USER_AGENT = 'source-link-checker/1.0'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Sequential, 1s apart, follows redirects, honours 429 + Retry-After. */
const fetchPage: PageFetcher = async (url) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    await sleep(1000)
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow', signal: AbortSignal.timeout(30_000) })
    if (res.status === 429) {
      await sleep((Number(res.headers.get('retry-after')) || 30) * 1000)
      continue
    }
    return { status: res.status, body: res.status === 200 ? await res.text() : '' }
  }
  throw new Error('rate limited')
}

function peopleNames(): Record<string, string> {
  const raw = readFileSync(join(root, 'public/people/index.json'), 'utf8')
  const { people } = JSON.parse(raw) as { people: Record<string, { name: string }> }
  return Object.fromEntries(Object.entries(people).map(([qid, p]) => [qid, p.name]))
}

const refs = [
  ...showSources(join(root, 'content/shows')),
  ...personSources(join(root, 'content/people'), peopleNames()),
]
const verdicts = await checkSources(refs, fetchPage)
for (const v of verdicts) console.log(`${v.skipped ? 'SKIP' : v.ok ? 'PASS' : 'FAIL'} ${v.ref.file} ${v.ref.url} ${v.ok && !v.skipped ? '' : v.reason}`.trimEnd())
const bad = verdicts.filter((v) => !v.ok)
console.log(`${verdicts.length - bad.length}/${verdicts.length} source checks passed (${verdicts.filter((v) => v.skipped).length} skipped)`)
process.exit(bad.length === 0 ? 0 : 1)
