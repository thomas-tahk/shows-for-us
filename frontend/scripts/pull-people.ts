// Usage (from frontend/):
//   npm run pull:people    live: Wikidata SPARQL + Commons imageinfo, for every person credited
//                          in public/catalog/shows/*.json and data/shows.json, plus the original casts in
//                          content/shows/*.yaml, read from the committed data/cast-qids.json (NOT re-resolved)
//   npm run pull:cast      the same, but first re-resolve the original casts live and rewrite
//                          data/cast-qids.json and data/cast-unresolved.json. Run on a dev machine only,
//                          never in CI: the result can drift with Wikidata.
//   npm run pull:cast -- --record   also save the raw cast responses to fixtures/cast/ (re-record the tests' input)
// Exit code 1 (and nothing written) on any failed request or when there is nothing to pull.
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { liveFetcher, recordingFetcher } from './fetchers.ts'
import { runPeople } from './people-run.ts'

const args = process.argv.slice(2)
const resolveCast = args.includes('--resolve-cast')
const record = args.includes('--record')
if (record && !resolveCast) throw new Error('--record needs --resolve-cast (it records the cast responses only)')

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const live = liveFetcher(1000, 5, 65_000) // 65s per request: slightly over the 60s SPARQL server timeout.
const recorder = recordingFetcher(live, join(root, 'fixtures'))

process.exitCode = await runPeople({
  fetcher: record ? (req) => (req.path.startsWith('cast/') ? recorder(req) : live(req)) : live,
  dataFile: join(root, 'data/shows.json'),
  catalogDir: join(root, 'public/catalog'),
  outDir: join(root, 'public/people'),
  cast: {
    resolve: resolveCast,
    contentDir: join(root, 'content/shows'),
    flagshipsFile: join(root, 'data/flagships.json'),
    qidsFile: join(root, 'data/cast-qids.json'),
    unresolvedFile: join(root, 'data/cast-unresolved.json'),
  },
  now: () => new Date().toISOString(),
  log: (m) => console.log(m),
})
