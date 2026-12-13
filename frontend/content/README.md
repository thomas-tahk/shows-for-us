# Curated show write-ups

One file per flagship: `content/shows/<slug>.yaml`. The slug must match `data/flagships.json`. Schema and validator: `src/data/writeup.ts` (`parseWriteup`). Pages read these files through `src/data/loadWriteups.ts` (`getWriteup(slug)`). `npm test` validates all of them.

## Fields

| Field | Required | Meaning |
|---|---|---|
| `slug`, `title` | yes | Match `flagships.json`. |
| `status` | yes | `awaiting-owner-check` or `owner-checked`. See below. |
| `sources_opened` | yes (boolean) | `false` = the cited URLs were not opened when drafting. See below. |
| `creators[]` | yes (may be empty) | `name`, `role`, `source`. |
| `history[]` | yes, 2 to 4 | A chapter: `chapter` (short title, unique in the file), `dates?` (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`), `years?` (shown under the heading: `"2016"` or `"2015 to 2017"`, years the chapter's own text states, only the show's own events (writing, workshops, premieres, transfers, awards, tours); never source-material or biography years; set by hand; omit when none), `text` (own words, short paragraph), `source`. Each chapter has its own source. |
| `original_cast[]` | yes (may be empty) | `person`, `role`, `production?` (e.g. "Broadway 2015"), `source`. |
| `productions[]` | yes (may be empty) | `name`, `chapter` (exact title of a `history[]` chapter; this is the timeline link), `venue`, `city`, `opened?`, `closed?` (each `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, a real calendar date), `note?`, `source`. |
| `awards[]` | yes (may be empty) | `name`, `year`, `source`. |
| `runs[]` | yes (may be empty) | Current or announced productions: `name`, `venue`, `city`, `start?`, `end?`, `ticket_url`, `source`, `checked` (`YYYY-MM-DD`). |
| `hero_file` | no | Commons file name (no `File:` prefix) for the show-page hero photo. The next `npm run pull` fetches it, with author and licence, instead of the Wikidata image. Omit to keep the pulled image. |
| `tickets` | no | `{ official_url, source }`: the show's official website. Omit if unsure. |

Unknown keys are rejected anywhere, so extra fields cannot slip in unsourced. Every fact carries a `source` http(s) URL. A fact without one fails validation and is cut, not guessed.

## License rules

- Write in your own words. Do not paste or lightly reword text from Wikipedia. Quoting Wikipedia is not allowed in write-ups: the schema has no fields for quoted text or its attribution, so history must be in our own words.
- `npm run check:sources` enforces this: a sourced sentence or chapter fails if it shares a run of 7 or more words with its source page. Each proper name or title (for example "The Phantom of the Opera") counts as one word. Chosen from the real data: 7 catches the known copies of the Lion King and Dear Evan Hansen reviews; shorter runs flag ordinary phrasing.
- IBDB, Playbill and BroadwayWorld (list in `src/data/bannedSources.ts`): never copy their text, cast lists or tables, and never use them as a `source`. They are linked only, through Wikidata IDs, by the pull script.
- Sources should be the show's Wikipedia article, another page you actually opened, or the official site.
- Ticketmaster event data never goes in these files. `runs` come from the show's official site only; if the site lists no run, leave it out.
- Images come from Commons only (handled by the pull, not here).

## `status` and `sources_opened`

- `status: awaiting-owner-check` is set on every drafted file. Only the owner changes it, to `owner-checked`, after reading the file against its sources.
- The show page note follows both fields: `sources_opened: false` shows "Draft"; `sources_opened: true` with `status: awaiting-owner-check` shows "Sources checked by the curator · not yet read by owner"; only `status: owner-checked` removes the note.
- `sources_opened: false` means the drafter wrote from memory and did not open the cited URLs. All 15 initial files are in this state. `runs: []` everywhere for the same reason: official sites could not be read, so Ticketmaster live dates cover "playing next" until runs are added.

## How the owner flips them

1. Open each `source` URL for the file and check every fact. Correct it or delete it. Add facts you can source.
2. Add `runs` from the official site, with `checked:` today's date.
3. When satisfied, set `sources_opened: true` and `status: owner-checked`.
4. Run `npm test` (from `frontend/`) and commit. Once `sources_opened` is `true`, sources other than Wikipedia or the official site are allowed; IBDB, Playbill and BroadwayWorld stay banned.

## Original cast -> Wikidata

`npm run pull:cast` (dev machine only; the weekly `pull:people` reads the committed map) reads every `original_cast[].person` (bare name, no qid in the YAML) and resolves it to a Wikidata Q-id: first the name linked from the show's enwiki article (name or its redirect target), then a single exact English-label match. Only human (P31 Q5) performers qualify (actor, singer, dancer, performing artist). Output: `data/cast-qids.json` (`slug -> name as written -> qid`) and `data/cast-unresolved.json` (`slug, name, reason`). Resolved people get a `{ slug, role: "cast", character }` credit in `public/people/`. Renaming a name in the YAML un-resolves it until the next pull; the people tests then fail until the pull is rerun.

# Curated person summaries

One file per person: `content/people/<qid>.yaml`, the file name is the Wikidata Q-id and must be in `public/people/index.json`. Schema and validator: `src/data/curatedPerson.ts`; loader: `src/data/loadPeopleSummaries.ts` (`getCuratedSentences(qid)`, build-time glob like write-ups). `tests/curatedPeople.test.ts` validates every file.

```yaml
sources_opened: true   # required; you opened every source below
sentences:
  - text: One sentence in your own words.
    source: https://en.wikipedia.org/wiki/...
```

Rejected: a sentence without `source`, a source on IBDB/Playbill/BroadwayWorld (`src/data/bannedSources.ts`), `sources_opened` missing or not `true`, unknown keys, a Q-id not in the people index.

## Catalogue filter labels (data/catalog-labels.json)

Hand labels for measuring the musical filter (`npm test` prints precision/recall per split).
Each label: `{qid, title, label, source, split}`; `source` must be an http(s) URL.

- `musical`: stage musical (incl. musical comedy, Victorian burlesque, jukebox).
- `opera`: opera, operetta, zarzuela, singspiel, oratorio and similar.
- `other`: ballet, revue, film, play, song, person, concert piece, and one-act "musical entertainments" and sketches (the German Reed pieces: Ages Ago, Our Island Home, No Cards, A Sensation Novel; Cups and Saucers).

Operetta vs musical rule (one rule, applied to every borderline piece): follow how the article's intro describes the piece. "operetta" or "comic opera" gives `opera`; "musical", "musical comedy" or "musical play" gives `musical`; when it names both, the first-named term wins (The White Horse Inn: operetta). Marcelle, Maytime, The Blue Paradise, Das Feuerwerk, Meine Schwester und ich: musical. Apple Blossoms, Babette, Eileen, The Charlatan, Yes: opera.

The labels were rule-assisted: article categories/infobox/body (not the intro sentence) fed a rule, then about 90 were hand-overridden. The override script is not kept; the labels file is the record.
`fixtures/catalog-labels/candidates.json` holds only the labelled candidate records (the full `data/catalog-candidates.json` is gitignored). Rebuild it after a fresh `npm run pull:catalog` with `npm run labels:fixture`.
