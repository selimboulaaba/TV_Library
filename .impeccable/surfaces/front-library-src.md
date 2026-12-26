---
version: 1
slug: "front-library-src"
primary_target: "front_library/src"
related_targets: []
---

## Scope
The whole TV Library web app (front_library/src): Home, Library, Discover/Search, Title detail, Sign in/Register, 404. Mode: Operate.

## Audience and job
Owner plus friends/family, evening on couch, laptop or phone. Jobs: pick what to watch next, update progress, add titles, look back.

## Direction contract
THESIS: The library is a streaming home screen built from your own shelf: rows of your artwork by status, where the focused tile grows to tell you what it is. Refuses the white SaaS card grid and the flat paginated poster dump.
OWN-WORLD: Deep blue-black ground (#0B0C10 / surface #14161C / raised #1C1F27), bone text #ECEAE4, artwork as the only colour, one warm marquee-amber accent #F4B740 for focus and primary action; status colours only on small status marks, each with its own glyph. League Gothic display for titles and row heads (title case), Hanken Grotesk for UI text (replaced Geist after the detector flagged it as overused), tabular figures for episodes and counts.
STORY: Visitor sees what they are watching and exactly where they paused, continues or bumps an episode in one tap, scans Up next and Waiting rows, jumps into the full Library (grid or list, sort, filter) or Discover to add from TMDB with one tap.
FIRST VIEWPORT: Left rail (desktop) / bottom bar (phone) with Home, Library, Discover and status counts. Hero: backdrop of the most recently touched Watching title, League Gothic title, "Paused at S02 E05", primary amber "Next episode", secondary "Details". Below: "Continue watching" row with focus-expanding tiles.
FORM: Streaming Title Wall challenger (pop-culture-shelf-streaming-title-card-wall), chosen by the user over list position 4 (Festival Catalogue). seed:7d0ae9e48198fba0. Raises kept: status never colour-only; one 2:3 poster registration everywhere; nothing vanishes (undo on remove and status change); progress edits never hidden behind focus (visible quick actions on every tile, always-on on touch).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved
Logo: Shelf Screen (concept A), chosen by the user; full mark in the UI, small-size cut for the favicon (branding/a-shelfscreen-small.svg).
