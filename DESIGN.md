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

<!-- impeccable:design-map -->
Name: TV Library
Colors: primary: marquee #F4B740; neutral: ink #0B0C10; feedback: danger #FB7185; status: status-watching #FF6B4A; overlay: scrim #0B0C10; primary: marquee-hover #F8C866; primary: marquee-ink #1A1305 (+16 more in the sidecar)
Fonts: League Gothic (display, headline, title); Hanken Grotesk (body, body-strong, label, figure)
Spacing: gutter-phone 16px, gutter-tablet 32px, gutter-desktop 48px, row-gap 12px, row-gap-wide 16px, grid-col-gap 16px, grid-row-gap 28px, section-gap 40px, rail-width 240px
Radius: md 6px, lg 8px, xl 12px, 2xl 16px, 3xl 24px, full 9999px
North Star: "The Streaming Title Wall"
Rules:
- The Artwork Is The Colour Rule. Surfaces and chrome stay in ink and bone.
- The Token Or Nothing Rule. Every colour comes from a theme token, composed with alpha where needed.
- The One Marquee Rule. Amber is the only accent.
- The Mark, Not The Paint Rule. Status colours are applied only to the small status glyph (13 to 20px) or the glyph inside a pill.
- The Marquee Case Rule. League Gothic is set in title case at weight 400 with a tight 0.92 line-height and balanced wrapping.
- The Two Voices Rule. League Gothic names things; Hanken Grotesk says everything else.
- The Tabular Figures Rule. Any number a person compares or updates (episodes, counts, ratings, runtimes) is set with tabular figures.
- (+1 more)
Elevation:
- Tile rest: 0 8px 24px -12px rgb(0 0 0 / 0.8)
- Tile focus: 0 0 0 2px ring, 0 16px 32px -12px rgb(0 0 0 / 0.9)
- Menu: 0 16px 40px -12px rgb(0 0 0 / 0.7)
- Toast: 0 12px 32px -8px rgb(0 0 0 / 0.6)
- Poster lift: 0 24px 48px -16px rgb(0 0 0 / 0.9)
- Card over wall: 0 32px 64px -24px rgb(0 0 0 / 0.9)
Don't:
- Don't return to indigo accents or a SaaS card grid with bordered cards; the light theme is the same title wall in daylight, not a different product.
- Don't add a second accent hue, or fill buttons, cards or banners with a status colour.
- Don't show status by colour alone.
- Don't set League Gothic in uppercase, bold, tracked-out, or below 24px.
- Don't use coloured glows, hard offset shadows, or light borders for elevation.
- Don't hide status or episode editing behind hover or focus only.
- Don't use bright amber (`marquee`) as text on light surfaces; use `accent`.
Full: .impeccable/design-full.md (read a section when you need its detail)
