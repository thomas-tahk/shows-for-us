# Plan — M3: the new look, person pages, sourced summaries

Vision: docs/chief/vision.md (M3 Shape answered 2026-12-12). Mockup: https://thomas-tahk.github.io/mockups/shows-for-us/23/combined.html
Branch: `m3-look-people` off `main`.

## Milestones

| | Milestone | Done-gate |
|---|---|---|
| **M3** | New look + person pages with photos + curated, sourced summaries + cleaner catalogue | I open Hamilton on my phone and it feels like stepping into the show. I tap Lin-Manuel Miranda, see his photo and two true, sourced lines about him, open his page, and jump to another show he made. |
| M4 | Narrative layer: sourced stories of how creators' careers intersected | I open a creator's page, read a short sourced story of a collaboration, and follow it to the other person and the show they made together. |

## Decisions I'm making (say so only if you disagree)

- **Palette:** Emerald & brass (greens/yellows) is the default — his pick 2026-12-13, "best so far, not 100%". Tokens in one file.
- **Person identity = Wikidata qid.** Route `/person/<qid>/<name-slug>` (slug cosmetic, so a Wikipedia rename never breaks a link — that's what broke the weekly refresh). Curated files `content/people/<qid>.yaml`.
- **"Everyone credited"** = composers, lyricists, librettists in the catalogue (~1,360 people) + flagship cast.
- **Catalogue show pages keep a styled placeholder hero in M3** (no image data for 2,400 shows yet). The 15 flagships get hand-picked hero photos.
- **Draft notice:** once a write-up's sources are opened it changes from "Draft" to a quiet "Sources checked by the curator · not yet read by owner". Only you flip `status` to owner-checked.
- **Curated summaries:** 2–3 own-words sentences per person, each linked to the page it came from, shown as a numbered superscript link.

## M3 issues

"Mac" = needs Wikipedia/Wikidata/Commons, so it runs on his Mac, not the cloud.

| # | Issue | Specialist | Blocked by | Done check |
|---|---|---|---|---|
| 1 | **Verify skill + feature map + touch project.** `.claude/skills/verify/` drives `vite preview` on real `public/` data through named journeys at 390px (touch-enabled Playwright project) and 1280px; `docs/feature-map.md`. Mockup screenshots committed to `docs/chief/mockups/` for taste-judge. | qa-engineer | — | "open Hamilton" journey produces both screenshots and passes |
| 2 | **Delete `backend/` and `shared/`** plus their README and curator-agent mentions. | general-build-helper | — | `git ls-files backend shared` empty; build, test, e2e green |
| 3 | **Look foundation.** CSS-var tokens (C2, light+dark), self-hosted Limelight / Playfair / Lora, restyled Navbar, Footer, ThemeToggle. | frontend-engineer | 1 | theme e2e green; Home + Hamilton screenshots pass taste-judge (ui) vs committed mockup shots |
| 4 | **Write-up schema v2.** `history[]` gains `chapter` title + optional `dates`; timeline entries reference a chapter; new draft-note logic (above) in ShowPage, show.spec, content/README. Migrate the 15 files mechanically (no new facts). | frontend-engineer | — | `npm test` validates v2; e2e: draft note text follows `sources_opened` |
| 5 | **Show hero.** H1 full-bleed spotlit photo with credit, title/subtitle/byline/chips; M4 parallax. Optional `hero_file` per flagship overrides the pulled image; catalogue shows get the placeholder. | frontend-engineer | 3 | e2e: Hamilton hero with photo + credit; catalogue show placeholder; transform changes on scroll, none under reduced-motion |
| 6 | **Hero photos for the 15 flagships** (Mac): pick the best Commons production/performance photo per show into `hero_file`, licence recorded; none → leave pulled image. | shows-for-us-curator | 5 | list of 15 with Commons URLs + licences in PR; every file resolves via Commons API in a test fixture |
| 7 | **Cast list + story chapters.** L1 dotted-leader rows with L3 round headshot (people-index photo, initials fallback); Story: first build 3 rendered variants of the story section (on a preview route) for him to react to — he wasn't sold on the S2+S4 hybrid — then ship the one he picks (default: the variant Fable picks). Counts derived from YAML. | frontend-engineer | 3, 4, 9 | e2e on Hamilton: rows == `original_cast.length`, chapters == `history.length`, dates ascending; no overflow at 390px |
| 8a | **Batch events endpoint** `/api/events?slugs=…` for the marquee: throttled to Ticketmaster's 5/s, cached, partial failures dropped. | backend-engineer | — | unit tests with real-shape fixtures incl. one failing slug; endpoint returns ordered soonest-first |
| 8c | **Where to see it.** Tickets get a prominent place: a "Tickets / playing near you" button in the show hero jumping to a restyled PlayingNext block (dates, cities, ticket links from runs + Ticketmaster), and each Home poster shows a "playing now" badge when 8a has dates. | frontend-engineer | 5, 8a | e2e: Hamilton hero button → tickets block with ticket link (mocked events); badge on a poster with events |
| 8b | **Home.** X1 large search at top, X3 "Playing next" marquee from 8a (hidden when empty), X2 poster wall of the 15 flagships using hero photos or gradient. | frontend-engineer | 3, 8a | home/search e2e green; marquee e2e with mocked 8a response; screenshots pass taste-judge |
| 9 | **People index — catalogue creators** (Mac + weekly Action): every credited qid → enwiki, description, P18 Commons photo + licence, reverse credits; sharded `public/people/`; qid→person map; e2e fixtures incl. Miranda + In the Heights shard and a `**/people/**` route; workflow add-paths, revert step, refresh-workflow test, timeout updated. | shows-for-us-curator | — | fixture tests; live pull covers 100% of catalogue qids; every credit links to an existing show slug (reciprocal check) |
| 10 | **Flagship cast resolution** (Mac): (show slug, name as written) → qid via the show article's links, then name match; must be human (P31=Q5) with a performer occupation; ambiguous → unresolved list. | shows-for-us-curator | 9 | test against a hand-checked list of 20 expected qids (0 wrong); unresolved list committed |
| 11 | **Person page** `/person/<qid>/<slug>`: photo + credit or placeholder, description, credits linking to shows, Wikipedia/Wikidata links, curated summary with numbered source links. Creators and cast on show pages link to it. | frontend-engineer | 3, 9, 12 | e2e: Hamilton → Lin-Manuel Miranda → photo, credit, "In the Heights" → click opens it |
| 12 | **Curated summary schema + loader + validator.** `content/people/<qid>.yaml`: `sentences[{text, source}]`, `sources_opened: true`; rejects unsourced sentences, banned sources, qid not in people index. Loader used by 11 and 13. | shows-for-us-curator | 9 | `npm test`: unsourced-sentence fixture fails, valid passes |
| 13 | **P3 hover bubble.** Photo, curated lines with source links (Wikipedia extract only when no curated file, labelled as such), "Full page" link. Hover, focus, tap; Esc closes. | frontend-engineer | 10, 11, 12 | touch e2e at 390px: tap Miranda → photo + curated sentence + its source link + page link |
| 14a–e | **Curate 3 flagships per issue** (Mac), Hamilton in 14a: re-source the show write-up (open each source, correct/cut, `sources_opened: true`) and write summaries for its people not done yet (dedupe by qid). | shows-for-us-curator | 4, 10, 12 | `npm test` green; reviewer opens 10% of sources; script checks every source URL resolves and contains the person's name |
| 15 | **Candidate dump + labelled test set** (Mac): write every catalogue candidate (kept and dropped) with its class flag to disk; hand-label ~150 tricky + 50 random kept titles, label from the article body or another source, not the intro; half held out. | shows-for-us-curator | — | `npm test` reports precision/recall on both halves; fails on a label without a source |
| 16 | **Tune the filter** on the tuning half only; re-pull catalogue. | shows-for-us-curator | 15 | held-out precision ≥ 0.95 and recall ≥ today's; count change reported |
| 17 | **Final data refresh**: re-pull people after 16, fail on any credit or link to a missing show/person. | shows-for-us-curator | 9, 10, 16 | integrity test green on real data |
| 18 | **Milestone done-gate**: the sentence above scripted at 390px touch on `vite preview` with real data, asserting the curated sentence + source link; verify-skill journey; final screenshots through taste-judge. | qa-engineer | 5, 6, 7, 8b, 8c, 11, 13, 14a–e, 17 | passes unmocked |

Start at once: 1, 2, 4, 8a, 9, 15. Then 3 → 5/7/8b/11; 9 → 10, 12 → 13, 14a–e; 15 → 16 → 17 → 18.

## Approval

Approved 2026-12-13 ("largely approve") with: palette → emerald & brass; tickets/now-playing more visible (→ 8c); story section re-explored as 3 options (→ 7).

## Cross-check (Codex + Fable, 2026-12-12)

Folded in: qid identity (renames), split people pull into creators (9) + cast (10), e2e fixtures for people, curated-text assertion in gate, draft-note logic owned once (4), schema for chapters (4), catalogue placeholder heroes + flagship hero picks (6), held-out filter eval + candidate dump (15), re-pull after tuning (17), batch events endpoint (8a), smaller curation batches merged with re-sourcing (14), self-hosted fonts, mockup shots in repo, touch project, parallax assertion, remove `shared/`.

Rejected:
- Catalogue-wide show images in M3 — 2,400 Commons lookups for pages people rarely open; placeholder is fine until asked.
- Per-show curation issues (15 issues) — 3 per issue after qid dedupe is ~15 people, fits one context.
