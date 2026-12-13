---
name: verify
description: Drive the real built Shows For Us site through named user journeys at 390px touch and 1280px desktop, with screenshots. Use before calling any frontend change done, and to reproduce UI bugs.
---

# Verify

Serves `vite preview` over the real `frontend/public/` catalogue and `frontend/data/`, then runs journeys in
`frontend/e2e/verify/journeys.spec.ts` in two Playwright projects:

| Project | Viewport | Input |
|---|---|---|
| `verify-touch-390` | 390x844, DPR 2 | `hasTouch` + `isMobile` (use `.tap()`) |
| `verify-desktop-1280` | 1280x800 | mouse |

## Run

```sh
cd frontend
npm ci
npx playwright install chromium     # once; skip if PLAYWRIGHT_BROWSERS_PATH is set
npx playwright test --project=verify-touch-390 --project=verify-desktop-1280
```

The config builds and starts `vite preview` itself (a per-checkout port derived from the folder path, or `E2E_PORT`; reuses a running one outside CI).
`npm run e2e` runs these projects plus the older mocked specs.

Screenshots land in `frontend/verify-screenshots/<journey>-<project>.png` (gitignored). Read them: a green
assertion does not mean it looks right.

## Journeys

| Name | Steps | Asserts |
|---|---|---|
| open Hamilton | Home, type "hamilton", tap result, show page | H1, "Original cast", no horizontal scroll, no console errors; shots `home`, `open-hamilton` |
| show hero photo (Hamilton + every show with a `hero_file`) | `/show/<slug>` | hero `<img>` is a Commons URL and, for curated shows, contains the `hero_file` name; credit links to the Commons file page; no horizontal scroll; shots `hero-<slug>`. `VERIFY_REAL_IMAGES=1` lets real Commons images through to look at them |
| open a person | Hamilton, tap Lin-Manuel Miranda in Created by, person page, tap In the Heights | person H1, photo with credit line, no horizontal scroll, no console errors, lands on `/show/in-the-heights`; shot `open-person` |
| theme toggle | Tap "Light mode", reload | `data-theme=light` persists; shot `theme-light` |

## What is real, what is stubbed

Real: built app, `public/catalog/`, `data/shows.json`, `content/shows/*.yaml`.
Stubbed: `upload.wikimedia.org` images (1px PNG; no internet needed), (also `thumb.wikimedia.org`), unless `VERIFY_REAL_IMAGES=1` is set for the hero journey. `/api/events` (Ticketmaster) is not
served by `vite preview`; Playing next falls back to its no-live-dates state (not asserted).

## Adding a journey

Add a `test('journey: <name>', ...)` in `journeys.spec.ts`, call `shoot(page, '<name>')`, add a row above and
in `docs/feature-map.md`. Name journeys after what the owner would do. Do not add the catalogue fixture here.
Keep the owner's data out of assertions where it changes (draft status, cast names); assert structure.

## Not covered yet

Catalogue show page, person hover card, person page error/not-found states (in `e2e/person.spec.ts`), Playing next with dates, not-found. Add as those features change.
