# Shows For Us — Vision
_Shape round 1, 2026-10-25_

## Intent
A public wiki for musicals and the performing arts: each show's history, the people who made and performed it, what's playing now and soon, and where to go buy tickets.

## Goals
- Browse and search shows, productions, and people (creators, production team, cast).
- See current and upcoming productions/performances.
- Link out to wherever tickets are sold. The site never sells tickets.
- Public, no accounts in the first version.

## Non-goals (for now)
- Ticket sales or checkout.
- Accounts, favorites, personalized feed, proximity alerts (the 2025 tracker plan). Possible later layer.
- Reviews.

## Depth decision (2026-10-25)
v1 hand-curates ~10–20 flagship shows in depth (agents draft from Wikipedia/Wikidata, owner spot-checks); every other show links out to IBDB via Wikidata IDs.

## Done-gate (confirmed 2026-10-25)
I search a musical I love, read its history and who wrote it and starred in it, see where it's playing next, and click through to buy tickets.

## Assumptions
- **Assumption (PARTLY VERIFIED 2026-10-25):** show history and people data can be sourced legally and at scale (Wikipedia/Wikidata, IBDB, Broadway APIs, etc.). Shows/creators/IDs: verified via Wikidata CC0 + Wikipedia CC BY-SA (14,369 musicals). Production + cast history at scale: refuted, Wikidata has cast on 693 shows and no production items for Hamilton; IBDB/Playbill/BWW have no API and terms unread or restrictive; the "Broadway API" is not on GitHub (Codeberg, closed code). Evidence: docs/chief/research/data-sources.md sections 1.1 to 1.6.
- **Assumption (PARTLY VERIFIED):** current and upcoming performances are available from Ticketmaster Discovery or similar, with ticket links allowed. API exists (5,000 calls/day, 5/s) and returns event URLs, but musical/touring coverage untested (no key) and terms bar caching Event Content beyond "reasonable periods". SeatGeek terms unreadable. Evidence: docs/chief/research/data-sources.md section 2.
- **Assumption (VERIFIED for show/people data; REFUTED for ticketing data):** static build works for Wikidata/Wikipedia/curated data. Ticketmaster event data must be fetched live (short-TTL), not baked into the build. Evidence: docs/chief/research/data-sources.md sections 2.1 and 3.
- **Assumption (VERIFIED, low risk):** start with musicals, widen later. Wikidata class dramatico-musical work (Q58483083) is queryable and broader theatre classes exist in the same graph; not studied beyond musicals. Evidence: docs/chief/research/data-sources.md section 1.1.
- **Assumption (STILL OPEN, leaning refuted for the backend):** v1 pipeline needs no Express/Postgres; React pages and the Ticketmaster client may be mined for the live-fetch piece. Not assessed against code this round. See docs/chief/research/data-sources.md section 3.

## Owner direction, 2026-11-06 (PR #21 feedback) — for later milestones, not M2
- **Presentation:** richer palette and visual design; this is a showcase for an art form, so go further than a utility look. Light/dark themes shipped in M2 (toggle in the navbar, default dark); the palette rework is its own milestone.
- **Photos:** person and show hero cards should carry photos wherever a source has one; stitching from several sources is fine. Hover cards already show the Wikipedia thumbnail when it exists.
- **Curated hover/summary text** instead of raw Wikipedia excerpts, with a deeper per-person and per-musical page to read more.
- **Narrative layer (the differentiator):** a very short, true story of who made each musical and how their careers connect. Never fabricated: every claim traceable to a source. Needs Shape (what a "narrative" is on this site) before Plan.
- **Open question:** why Wikipedia/Wikidata/IBDB as the main sources (he asked). Answer: free, structured, linkable and licence-clear; IBDB is the Broadway authority. Revisit in Research for richer narrative sources.

## M3 Shape (2026-12-10) — answered 2026-12-12
Proposed M3: new visual direction (A Playbill / B Marquee / C per-show worlds, mockups at https://thomas-tahk.github.io/mockups/shows-for-us/23/), person pages with Commons photos, curated summaries where every sentence cites an opened source, re-sourcing the 15 flagship write-ups, a labelled test set for the musical filter, deleting backend/. Narrative/connections layer → M4.
Proposed done-gate: I open Hamilton on my phone and it feels like stepping into the show; I tap Lin-Manuel Miranda, see his photo and two true, sourced lines, open his page, and jump to another show he made.

### His design picks (2026-12-12, parts page)
`T1 T2 C2 H1 P3 L1 L3 S2 S4 M4 X2 X3`
- Type: headline/subtitle fonts from T1 (programme serif) + T2 (marquee display)
- Colour: C2 velvet red & black, least offensive; not sold on any palette — offer alternatives
- Hero: H1 full-bleed spotlit photo
- Person hover: P3 floating photo bubble (tentative)
- Cast list: hybrid of L1 dotted-leader programme + L3 headshot grid
- Story: S2 numbered-chapters look carrying S4 timeline history content
- Motion: M4 subtle parallax (M1 curtain rise rejected: starts with view obscured)
- Home: hybrid X2 poster wall + X3 tonight's marquee, with X1 search prominent

### His answers to #23's 8 questions (2026-12-12): all recommendations accepted
1a M3 = new look + person pages w/ photos + curated summaries; narrative layer → M4
3a every catalogue person gets an auto Wikidata page; ~120 flagship people also get curated summaries
4 Commons photos only, credit shown; styled placeholder otherwise
5 summaries written on his Mac (Wikipedia reachable); every sentence links its opened source; test fails unsourced sentences; flagship write-ups re-sourced, Draft notice removed
6 catalogue filter fixed in M3 via ~150 hand-labelled titles
7 delete backend/
8 the 13 open M1/M2 decisions stay as built
M3 done-gate (accepted): I open Hamilton on my phone and it feels like stepping into the show. I tap Lin-Manuel Miranda, see his photo and two true, sourced lines about him, open his page, and jump to another show he made.
Combined mockup: https://thomas-tahk.github.io/mockups/shows-for-us/23/combined.html (reaction pending; folded into plan approval)
