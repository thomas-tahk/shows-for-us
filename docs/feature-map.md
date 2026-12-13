# Feature map

Every feature as the owner names it, where it lives, and which verify journey covers it.
Paths are under `frontend/`. Update this file when a feature is added, renamed or removed.

| Feature (owner's name) | Where it lives | Verify journey |
|---|---|---|
| Home / "Find a musical" | `src/pages/HomePage.tsx` | open Hamilton |
| Search shows (title or creator, typo-tolerant) | `HomePage.tsx`, `src/data/search.ts`, `src/data/useCatalogIndex.ts` | open Hamilton |
| Featured shows (the 15 flagships) | `src/data/catalog.ts`, `data/shows.json`, `content/shows/*.yaml` | open Hamilton (opens one) |
| Full catalogue (~2,400 musicals, index + shards) | `public/catalog/index.json`, `public/catalog/shows/NNN.json`, `src/data/catalogIndexCache.ts` | not yet |
| Show page (flagship): hero, Created by, Awards, Wikipedia summary, History, Original cast, Productions, Links | `src/pages/ShowPage.tsx`, `src/components/show/*` | open Hamilton |
| Draft notice ("these facts haven't been checked") | `ShowPage.tsx` (`isDraft`) | open Hamilton (screenshot only) |
| Show page (catalogue): Wikipedia summary, creators, premiere, IBDB link | `src/pages/CatalogShowPage.tsx`, `src/components/show/CatalogShowBody.tsx` | not yet |
| Playing next (live dates, official link) | `src/components/show/PlayingNext.tsx`, `src/data/useShowEvents.ts`, `api/events.ts` (Ticketmaster; needs key) | not yet (mocked in `e2e/playing-next.spec.ts`) |
| Person page (`/person/<qid>/<slug>`): stage header, credits, curated About | `src/pages/PersonPage.tsx`, `src/components/PersonLink.tsx`, `src/data/person.ts`, `src/data/usePerson.ts`, `src/data/personPath.ts`, `src/data/personRoles.ts`, `public/people/` | open a person |
| Person hover card (creator/cast popup) | `src/components/PersonHoverCard.tsx`, `src/data/personSummary.ts` | not yet |
| Wikipedia attribution (CC BY-SA) | `src/components/show/WikipediaAttribution.tsx`, `Footer.tsx` | open Hamilton (asserted in `e2e/show.spec.ts`) |
| Light / dark theme toggle | `src/components/ThemeToggle.tsx` | theme toggle |
| Navbar, footer | `src/components/Navbar.tsx`, `Footer.tsx` | every journey |
| Not-found page | `src/pages/NotFoundPage.tsx` | not yet (`e2e/show.spec.ts`) |
| Show hero photo (curated Commons photo via `hero_file`, credit shown) | `content/shows/*.yaml` `hero_file`, `scripts/pull-lib.ts`, `src/components/show/ShowHero.tsx` | show hero photo |
| Weekly data refresh | `scripts/pull*.ts`, `.github/workflows` | out of scope for verify |

Planned in M3 (docs/chief/plan-M3.md), not built: poster wall, marquee, story chapters.
