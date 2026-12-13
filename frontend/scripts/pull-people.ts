// Usage (from frontend/):
//   npm run pull:people    live: Wikidata SPARQL + Commons imageinfo, for every person credited
//                          in public/catalog/shows/*.json and data/shows.json, plus the original casts in
//                          content/shows/*.yaml (-> data/cast-qids.json, data/cast-unresolved.json)
// Exit code 1 (and nothing written) on any failed request or when there is nothing to pull.
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { liveFetcher } from './fetchers.ts'
import { runPeople } from './people-run.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

process.exitCode = await runPeople({
  // 65s per request: slightly over the 60s SPARQL server timeout.
  fetcher: liveFetcher(1000, 5, 65_000),
  dataFile: join(root, 'data/shows.json'),
  catalogDir: join(root, 'public/catalog'),
  outDir: join(root, 'public/people'),
  cast: {
    contentDir: join(root, 'content/shows'),
    flagshipsFile: join(root, 'data/flagships.json'),
    qidsFile: join(root, 'data/cast-qids.json'),
    unresolvedFile: join(root, 'data/cast-unresolved.json'),
  },
  now: () => new Date().toISOString(),
  log: (m) => console.log(m),
})
