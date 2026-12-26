---
name: TV Library
description: A private streaming home screen built from your own shelf of movies and series.
colors:
  ink: "#0B0C10"
  ink-800: "#14161C"
  ink-700: "#1C1F27"
  ink-600: "#272B35"
  ink-500: "#363B47"
  raised: "#1C1F27"
  bone: "#ECEAE4"
  bone-muted: "#A7A9B0"
  bone-dim: "#7E818B"
  veil: "#FFFFFF"
  marquee: "#F4B740"
  marquee-hover: "#F8C866"
  marquee-ink: "#1A1305"
  accent: "#F4B740"
  ring: "#F4B740"
  danger: "#FB7185"
  scrim: "#0B0C10"
  on-scrim: "#ECEAE4"
  status-watching: "#FF6B4A"
  status-towatch: "#6E9BFF"
  status-waiting: "#E879B9"
  status-completed: "#4CC38A"
  status-dropped: "#8B8F99"
typography:
  display:
    fontFamily: "League Gothic, Impact, sans-serif"
    fontSize: "88px"
    fontWeight: 400
    lineHeight: 0.92
    letterSpacing: "0.005em"
  headline:
    fontFamily: "League Gothic, Impact, sans-serif"
    fontSize: "72px"
    fontWeight: 400
    lineHeight: 0.92
    letterSpacing: "0.005em"
  title:
    fontFamily: "League Gothic, Impact, sans-serif"
    fontSize: "30px"
    fontWeight: 400
    lineHeight: 0.92
    letterSpacing: "0.005em"
  body:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.625
    fontFeature: "\"ss01\", \"cv11\""
  body-strong:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.375
  label:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  figure:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    fontFeature: "\"tnum\""
rounded:
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  3xl: "24px"
  full: "9999px"
spacing:
  gutter-phone: "16px"
  gutter-tablet: "32px"
  gutter-desktop: "48px"
  row-gap: "12px"
  row-gap-wide: "16px"
  grid-col-gap: "16px"
  grid-row-gap: "28px"
  section-gap: "40px"
  rail-width: "240px"
components:
  button-primary:
    backgroundColor: "{colors.marquee}"
    textColor: "{colors.marquee-ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.marquee-hover}"
    textColor: "{colors.marquee-ink}"
  button-secondary:
    backgroundColor: "rgba(255, 255, 255, 0.10)"
    textColor: "{colors.bone}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "rgba(255, 255, 255, 0.16)"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.bone-muted}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  button-ghost-hover:
    backgroundColor: "rgba(255, 255, 255, 0.06)"
    textColor: "{colors.bone}"
  button-small:
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "36px"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.bone-muted}"
    rounded: "{rounded.full}"
    size: "40px"
  tile-action:
    backgroundColor: "rgba(11, 12, 16, 0.75)"
    textColor: "{colors.bone}"
    rounded: "{rounded.full}"
    size: "36px"
  field:
    backgroundColor: "{colors.ink-800}"
    textColor: "{colors.bone}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  field-focus:
    backgroundColor: "{colors.ink-700}"
  select:
    backgroundColor: "{colors.ink-800}"
    textColor: "{colors.bone}"
    rounded: "{rounded.xl}"
    padding: "0 36px 0 12px"
    height: "40px"
  chip:
    backgroundColor: "rgba(255, 255, 255, 0.07)"
    textColor: "{colors.bone}"
    rounded: "{rounded.full}"
    padding: "0 12px"
    height: "32px"
  choice-selected:
    backgroundColor: "{colors.bone}"
    textColor: "{colors.ink}"
  status-pill:
    backgroundColor: "rgba(11, 12, 16, 0.80)"
    textColor: "{colors.bone}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "4px 8px"
  poster-tile:
    backgroundColor: "{colors.ink-700}"
    rounded: "{rounded.xl}"
  panel:
    backgroundColor: "{colors.ink-800}"
    rounded: "{rounded.2xl}"
    padding: "20px"
  menu:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.bone}"
    rounded: "{rounded.xl}"
    padding: "6px"
  nav-link-active:
    backgroundColor: "rgba(255, 255, 255, 0.08)"
    textColor: "{colors.bone}"
    rounded: "{rounded.xl}"
    height: "44px"
---

# Design System: TV Library

## Overview

**Creative North Star: "The Streaming Title Wall"**

TV Library looks like the home screen of a streaming service, except every tile on it comes from your own shelf. The ground is a deep blue-black that disappears behind the artwork; posters and backdrops supply nearly all of the colour, and the chrome around them stays bone-white and quiet. Content is organised as horizontal rows by status ("Continue watching", "Up next", "Waiting for new episodes", "Recently finished"), each headed in tall condensed League Gothic, and the full Library and Discover pages fall back to a dense 2:3 poster grid or a one-line list.

The signature move is focus growth: the tile under the pointer or keyboard focus scales up, picks up an amber ring and a deep drop shadow, and reveals a short info panel inside the poster (rating, year and type, genres, where you paused), while its neighbours dim back. Progress is never hidden behind that move. Every library tile carries a visible quick-action button, always on for touch, so status changes and "next episode" happen in place.

The density is media-app, not dashboard: big artwork, few words, one warm accent. The world explicitly replaced the earlier indigo-on-white SaaS card grid and the flat paginated poster dump.

Dark is the default room. A light theme ("daylight on the same shelf") re-maps the same tokens: the ink scale turns to cool paper and white, bone turns to near-black, status marks and accent text deepen for contrast, and shadows soften. The choice is System, Light or Dark; System follows the OS, and the saved choice is applied before first paint.

**Key Characteristics:**
- Ink ground in tonal steps (blue-black in dark, cool paper in light); artwork is the only real colour.
- Every colour is a theme token (RGB channels on the root), so one set of classes serves both modes.
- One marquee-amber accent for focus, primary action and the active marker.
- Status colours appear only on small status marks, always paired with their own icon and usually a label.
- League Gothic display in title case for titles and row heads; Hanken Grotesk for every UI string.
- Tabular figures for episodes, counts and ratings.
- One 2:3 poster registration and one 16:9 backdrop registration everywhere.
- Rows scroll horizontally with native snap; the focused tile grows, the rest step back.

## Colors

A near-black, slightly blue stage lit by poster art, with bone-white type and a single amber marquee light. Frontmatter values are the dark (default) theme; the light theme re-maps the same tokens (table below). Colours are stored as RGB channels in CSS variables and composed with alpha, so translucency is always a token at an opacity, never a new colour.

### Primary
- **Marquee Amber** (`marquee`): the one accent, as a fill: primary buttons ("Next episode", "Add to library", "Sign in"), the circular next-episode and add buttons on tiles, the active tab underline, the checked dot in menus, the rating star fill, text selection (at 35%) and the toast progress bar. Identical in both themes.
- **Marquee Bright** (`marquee-hover`): hover state for amber fills only.
- **Marquee Ink** (`marquee-ink`): the near-black brown used for text and icons on amber fills.
- **Accent Text** (`accent`): amber as text or glyph: inline text actions ("Read more", "Clear filters"), the active-nav icon, the current-episode marker, link hover. Same amber as the fill in dark; deep amber in light, because bright amber text fails contrast on paper.
- **Focus Amber** (`ring`): the keyboard focus outline, the tile focus ring and the field caret. Slightly deeper than the fill in light.

### Neutral
- **Theatre Ink** (`ink`): page ground, desktop rail, phone bars (at 85 to 90% with blur), the bottom stop of every backdrop gradient, and the browser theme colour (dark #0B0C10, light #F3F4F7).
- **Seat Shadow** (`ink-800`): panels and wells: library-control panel on Title, empty states, field and select backgrounds, segmented-control tracks (including the theme switch), the auth card. Pure white in light.
- **Raised Ink** (`ink-700`): artwork placeholders, skeletons, avatar disc, focused field background.
- **Raised** (`raised`): floating layers: menus and toasts. Equals ink-700 in dark; pure white in light, so popovers read as lifted paper.
- **Ink Line** (`ink-600`): field and select borders at rest, the selected segment in a segmented control, scrollbar thumb.
- **Ink Line Strong** (`ink-500`): field and select borders on hover, scrollbar thumb on hover.
- **Bone** (`bone`): primary text, titles, active nav labels, and the fill of selected choices (status radio, type chips, current page).
- **Bone Muted** (`bone-muted`): secondary text: metadata lines, overview copy, inactive nav, field labels, icon-button glyphs.
- **Bone Dim** (`bone-dim`): tertiary text: captions under tiles, counts, hints, placeholders, small section labels.

- **Veil** (`veil`): the hairline and wash colour, always used at low opacity: white in dark, near-black ink in light. Veil at 6% for rail, bar and divider borders and menu and card rings; 5% for list-row separators; 4 to 8% for hover and active washes; 30% for link underlines.

### Feedback
- **Danger Rose** (`danger`): errors and destructive actions only: inline error text and alerts (danger at 10% fill under danger text), the "Remove" menu item and button (danger text, a 10% danger wash on hover). Rose, deliberately distinct from the Watching ember.

### Light theme
The same tokens, re-mapped under the light root. The three marquee values are unchanged.

| Token | Light | Token | Light |
|---|---|---|---|
| ink | #F3F4F7 | veil | #0F1220 |
| ink-800 | #FFFFFF | accent | #966200 |
| ink-700 | #E9EBF0 | ring | #B07414 |
| ink-600 | #DADDE4 | danger | #BE123C |
| ink-500 | #C4C8D1 | status-watching | #D64624 |
| raised | #FFFFFF | status-towatch | #2C60D4 |
| bone | #111217 | status-waiting | #BA3289 |
| bone-muted | #484B56 | status-completed | #168752 |
| bone-dim | #606370 | status-dropped | #6A6F7A |

### Status marks
Each status owns a hue and a Feather icon, and the two always travel together. Each hue has a dark value and a deeper light value.
- **Watching** (`status-watching`, play-circle).
- **To watch** (`status-towatch`, bookmark).
- **Waiting** (`status-waiting`, clock).
- **Completed** (`status-completed`, check-circle). Also the "already in your library" check on Discover tiles.
- **Dropped** (`status-dropped`, x-circle).

### Named Rules
**The Artwork Is The Colour Rule.** Surfaces and chrome stay in ink and bone. If a screen has colour that did not come from a poster, a backdrop, amber, a status mark, or danger on an error, it is off-system.

**The Token Or Nothing Rule.** Every colour comes from a theme token, composed with alpha where needed. No literal white or hex in chrome: a literal survives only one theme. Literal black is kept for shadows and the trailer backdrop; overlays on artwork use the fixed `scrim` token, which is dark in both themes.

**The One Marquee Rule.** Amber is the only accent. It marks where you are (focus, active nav, active tab) and what to do next (the primary button); beyond that it appears only as small inline accents. Never introduce a second accent hue.

**The Mark, Not The Paint Rule.** Status colours are applied only to the small status glyph (13 to 20px) or the glyph inside a pill. They never fill a surface, tint a card, or colour a title, and the glyph is never shown without its icon shape carrying the meaning.

## Typography

**Display Font:** League Gothic (with Impact, sans-serif)
**Body Font:** Hanken Grotesk (with ui-sans-serif, system-ui, sans-serif)

**Character:** A tall condensed marquee face for names of things (titles, page names, row heads) against a warm, slightly humanist grotesk for everything you read or press. Body text runs with stylistic sets `ss01` and `cv11` enabled.

### Hierarchy
- **Display** (League Gothic 400, 52px phone / 72px tablet / 88px desktop, line-height 0.92): the hero title on Home and the title on the Title page (44 / 60 / 72 / 88px there); 88 to 120px on the 404. Clamped to two lines in the hero.
- **Headline** (League Gothic 400, 56px phone / 72px desktop): page names ("Library", "Discover"); 44px for the auth card heading.
- **Title** (League Gothic 400, 30px, 34px on wider rows): row heads, library group heads, "Story"; 32 to 34px for empty-state headings; 26px for the title on a Continue tile; 28px for the wordmark.
- **Body** (Hanken Grotesk 400, 15px, relaxed 1.625 for paragraphs): UI text, overviews (16px on Title, capped at 68ch), hero metadata. Tile titles use 15px medium at 1.375.
- **Body strong** (Hanken Grotesk 600, 15px): button labels; 14px on small buttons.
- **Label** (Hanken Grotesk 400 to 500, 13px; 12px inside the tile info panel; 11px for stepper captions): captions, counts, hints, pill text (12px medium).
- **Figure** (`tnum`): tabular numerals on every episode code ("S02 E05"), count, rating, runtime and page number.

### Named Rules
**The Marquee Case Rule.** League Gothic is set in title case at weight 400 with a tight 0.92 line-height and balanced wrapping. No uppercase display, no tracking-out, no bold.

**The Two Voices Rule.** League Gothic names things; Hanken Grotesk says everything else. Display never appears below 24px (the missing-art placeholder title), and Hanken never sets a title or row head.

**The Tabular Figures Rule.** Any number a person compares or updates (episodes, counts, ratings, runtimes) is set with tabular figures.

## Layout

The app is a fixed left rail (240px, desktop at 1024px and up) or a sticky 56px top bar plus a 64px three-item bottom bar (phone), around a full-bleed content column. The rail carries Home, Library, Discover, then "Your shelf" with one row per status (mark, label, tabular count), then the signed-in user at the bottom.

Horizontal gutters step 16px / 32px / 48px at phone / 640px / 1024px and are shared by row headers, row scrollers (as scroll padding) and page content, so poster edges line up with headings. Home and Title open with a full-bleed backdrop band (Home hero: 430px minimum, `min(58svh, 540px)`), darkened by a bottom-up and a left-to-right ink gradient, with the content anchored bottom-left in a 672px column.

Rows are horizontal scrollers with mandatory snap, 12px gaps (16px from 640px), hidden scrollbars, and paging arrows from 768px. Poster tiles in rows are 136 / 160 / 172px wide; Continue tiles are 16:9 at 280 / 360 / 400px. Grids run 2, 3 (420px), 4, 5, 6, 7 columns with 16px column gaps and 28px row gaps. Stacked rows sit 32px apart (40px from 640px). The list view is a single-line grid row (48px thumbnail, title block, progress, status select, last touched, actions) that sheds columns as the viewport narrows.

## Elevation & Depth

Depth comes from tonal layering of the ink scale (ink, 800, 700, raised) plus deep, soft, downward black shadows on things that float over artwork or over the page. Shadows are ambient and heavily negative-spread so they read as darkness beneath an object, never as an outline. Backdrops are separated from content by ink gradients, not by borders.

Every shadow alpha is multiplied by a shadow-strength variable (`--sh`: 1 in dark, 0.3 in light), written as `rgb(0 0 0 / calc(alpha * var(--sh)))`. The values below give the dark alpha.

### Shadow Vocabulary
- **Tile rest** (`box-shadow: 0 8px 24px -12px rgb(0 0 0 / 0.8)`): every poster and Continue tile at rest.
- **Tile focus** (`box-shadow: 0 0 0 2px ring, 0 16px 32px -12px rgb(0 0 0 / 0.9)`): the focused or hovered tile, together with `scale(1.04)`.
- **Menu** (`box-shadow: 0 16px 40px -12px rgb(0 0 0 / 0.7)` plus a 1px ring of veil at 6%): popover menus.
- **Toast** (`box-shadow: 0 12px 32px -8px rgb(0 0 0 / 0.6)` plus the veil ring): toasts.
- **Poster lift** (`box-shadow: 0 24px 48px -16px rgb(0 0 0 / 0.9)`; 16px/32px/-12px on the phone poster): the large poster on the Title page.
- **Card over wall** (`box-shadow: 0 32px 64px -24px rgb(0 0 0 / 0.9)` plus the veil ring and backdrop blur): the auth card over its poster wall.

Anything sitting on artwork uses `scrim` (a fixed blue-black, the same in both themes) at 70 to 95% opacity with backdrop blur, and `on-scrim` (fixed bone) for its text: tile status discs, quick-action buttons, pills, continue-card captions and the focus info panel. Overlays on artwork stay dark in light mode, as in streaming apps; page chrome (the Back button, phone bars) uses translucent ink and follows the theme.

### Named Rules
**The Darkness Below Rule.** Shadows are black, soft and pulled downward with negative spread, and always scaled by the shadow-strength variable. No coloured glows, no hard offset shadows, no light borders standing in for elevation.

## Shapes

Gently rounded, never pill-everything. Interactive rectangles (buttons, fields, selects, nav links, poster frames, menus, segmented tracks) use 12px corners; small buttons, menu items, segments and list rows use 8px; list thumbnails and small links 6px. Large containers step up: panels, empty states and the trailer frame 16px, the auth card 24px. Circles are reserved for icon buttons, tile action buttons, status discs, pills, genre chips, type chips and the avatar. The keyboard focus outline is 2px `ring` at 2px offset with 6px corners. Toasts use 14px corners.

Artwork is always clipped to its frame at a fixed ratio: 2:3 for posters, 16:9 for backdrops. Missing art keeps the frame and shows the title in League Gothic on an ink gradient.

## Components

### Buttons
Confident and tactile: solid fills, 44px tall, a 0.97 press scale.
- **Shape:** 12px corners; 8px on the small (36px) size.
- **Primary:** amber fill, marquee-ink text, 15px semibold, 16px side padding; heroes and auth use a 48px height with 20px padding.
- **Hover / Focus / Active:** amber brightens on hover; ring focus outline; `scale(0.97)` on press over 160ms with the out curve; disabled at 50% opacity.
- **Secondary:** translucent white (10%, 16% on hover) with bone text, for "Details", "Play trailer", "Try again".
- **Ghost:** no fill, bone-muted text; gains a 6% white wash and bone text on hover.
- **Icon button:** 40px circle, bone-muted glyph, 8% white wash on hover, `scale(0.94)` on press.
- **Destructive:** a small ghost button or menu item in danger text, with a 10% danger wash on hover.

### Chips and choices
- **Genre chip:** 32px tall full-round pill, veil at 7% fill, bone text, 12% on hover; links into a filtered Library.
- **Selected choice:** the selected item in a choice set inverts to a bone fill with ink text (status radio on Title, Movies/Series chips on Discover, current page in the paginator). Unselected items are a faint veil or ink-800 fill with bone-muted text.
- **Status pill:** full-round translucent ink with blur, status glyph plus label in 12px medium bone.

### Cards / Containers
- **Corner Style:** 16px (panels, empty states), 24px (auth card).
- **Background:** ink-800, with no border.
- **Shadow Strategy:** flat on the page; only the auth card, which floats over imagery, takes the card-over-wall shadow.
- **Internal Padding:** 16 to 20px for control panels, 24 to 32px for the auth card and empty banners.

### Inputs / Fields
- **Style:** 44px tall, ink-800 fill, 1px ink-600 border, 12px corners, 15px bone text, bone-dim placeholder, amber caret.
- **Hover:** border to ink-500.
- **Focus:** border shifts to `ring` and the fill rises to ink-700; no glow.
- **Search:** the Discover search is the hero field: 56px tall, 16px corners, 17px text, leading search glyph.
- **Select:** 40px, same materials, custom chevron in bone-muted.
- **Error:** an inline alert block below the fields: danger at 10% fill, danger text, 12px corners.

### Navigation
- **Rail link:** 44px row, 12px corners, 15px medium. Inactive is bone-muted with a 4% veil wash on hover; active is bone on an 8% veil wash with the icon in accent.
- **Shelf links:** 36px rows with status glyph, label and tabular count in bone-dim.
- **Phone bottom bar:** three equal 64px cells, icon over 12px label, active label bone with accent icon, inactive bone-dim; translucent ink with blur and safe-area padding.
- **Tabs (Library status):** 44px tabs over a veil hairline at 6%; the active tab is bone with a 2px amber underline.
- **Segmented control:** ink-800 track with ink-600 border; selected segment ink-600 with bone text.
- **Theme switch:** System / Light / Dark as a three-segment radio group (monitor, sun, moon glyphs) at the foot of the rail: ink-800 track, 32px segments with 8px corners, selected ink-600 with a bone glyph, others bone-dim. In tight spaces (phone top bar, auth page) it collapses to one icon button that steps through the three.

### Poster Tile (signature)
A 2:3 poster in a 12px frame with the tile-rest shadow, a status disc (28px translucent circle with the status glyph) top-left, the quick-action button (36px translucent circle, "more" glyph) top-right, and below it a 15px medium title and a 13px bone-dim caption (year and type, or the paused episode in tabular figures). On hover or focus the frame scales to 1.04 with the amber ring, an info panel fades and rises 6px inside the bottom of the poster over an ink gradient, and sibling tiles in the same row or grid dim to 55% opacity (pointer devices only). On touch, the quick action stays fully visible. Discover tiles swap the action for a 36px amber "+" that opens an "Add to…" status menu, or a completed-green check when already saved.

### Continue Tile
A 16:9 backdrop tile for in-progress titles: League Gothic title at 26px and a tabular "Paused at S02 E05" line over a bottom ink gradient, with a 40px amber next-episode button bottom-right.

### Menu
A portal popover: raised, 12px corners, 6px padding, 208px minimum width, the menu shadow and the veil ring at 6%. It opens with a 160ms pop (scale 0.96 to 1, fade) from the corner nearest its trigger. Items are 40px rows with 8px corners and a veil wash at 7% on hover or focus; status items carry their glyph and an amber dot on the current one; the destructive item uses danger text and wash; dividers are veil hairlines at 6%.

### Progress Stepper
Two bounded season/episode steppers (ink-800 well, ink-600 border, minus/plus icon buttons around a tabular two-digit value under an 11px caption) beside a primary "Next episode" button; changes save after a short pause.

## Do's and Don'ts

### Do:
- **Do** keep every surface on the ink scale (`ink`, `ink-800`, `ink-700`, `raised`) and let artwork carry colour.
- **Do** take every colour from a theme token and check both themes; use veil at low opacity for hairlines and washes, never literal white.
- **Do** keep amber to focus, the primary action, active markers, and small inline accents (rating star, inline text actions); fills use `marquee`, text uses `accent`, focus uses `ring`.
- **Do** pair every status colour with its icon, and keep status colour on marks 13 to 20px in size.
- **Do** set titles, page names and row heads in League Gothic, title case, weight 400, line-height 0.92.
- **Do** use tabular figures for episode codes, counts, ratings and runtimes.
- **Do** frame posters at 2:3 and backdrops at 16:9, with a titled placeholder in the same frame when art is missing.
- **Do** keep progress actions visible on every library tile: hover-revealed at 80% on pointer devices, always on for touch.
- **Do** use the out curve `cubic-bezier(0.23, 1, 0.32, 1)` for transforms (150 to 220ms) and plain ease for colour and opacity; respect reduced motion.
- **Do** put content that sits on artwork on translucent ink with backdrop blur.
- **Do** write shadows as black scaled by the shadow-strength variable.
- **Do** use `danger` for errors and destructive actions, never a status colour.

### Don't:
- **Don't** return to indigo accents or a SaaS card grid with bordered cards; the light theme is the same title wall in daylight, not a different product.
- **Don't** add a second accent hue, or fill buttons, cards or banners with a status colour.
- **Don't** show status by colour alone.
- **Don't** set League Gothic in uppercase, bold, tracked-out, or below 24px.
- **Don't** use coloured glows, hard offset shadows, or light borders for elevation.
- **Don't** hide status or episode editing behind hover or focus only.
- **Don't** use bright amber (`marquee`) as text on light surfaces; use `accent`.
