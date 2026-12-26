# AgentEval Studio — DESIGN.md

Design system for humans and AI agents working on this project. If a change
disagrees with this file, either the change or this file is wrong — fix one,
never silently drift.

## Identity

- **Feel:** a research lab bench at night. Charcoal surfaces, one solid violet
  accent, editorial serif italics for emphasis, mono labels like instrument
  readouts. Cinematic, honest, never "AI-gradient" generic.
- **Signature element:** the run-replay chart in the hero (play/scrub through
  recorded runs while the pass-rate line draws itself). Protect it; new
  decoration must not compete with it.
- **Honesty is a design rule:** mock data is labelled MOCK, numbers are real
  local counts, limits are stated on the page. No invented stats, logos,
  testimonials or user counts — ever.

## Tokens (source of truth: `assets/css/styles.css` `:root`)

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#0a0a0c` | page background (charcoal) |
| `--bg2` | `#101014` | strips, marquee, footer |
| `--panel` | `#131318` | cards and panels |
| `--line` / `--line2` | `#26262f` / `#33333f` | borders |
| `--text` | `#f4f2ec` | primary text (warm off-white) |
| `--muted` / `--faint` | `#a7a5ad` / `#6f6d78` | secondary / tertiary text |
| `--violet` / `--violet2` | `#8b5cf6` / `#a78bfa` | the one accent (solid, never a gradient wash) |
| `--green` / `--amber` / `--red` | `#4ade80` / `#fbbf24` / `#f87171` | pass / warning-mock / fail only |
| `--ease` | `cubic-bezier(.22,1,.36,1)` | default motion curve |
| `--pad` | `clamp(20px,5vw,72px)` | page gutter |

Rules: violet is solid; semantic colours mean pass/warn/fail and nothing
else; radius scale is 13–26px (pills 99px); shadows are deep and soft, never
coloured except the violet glow under primary buttons and the replay line.

## Typography

- **Space Grotesk** — UI and headlines (600, tight `-0.02em` tracking).
- **Instrument Serif italic** — one emphasised word per headline (`<em>`),
  section numbers, logo "Studio". Never body text.
- **JetBrains Mono** — eyebrows, tags, readouts, table headers, code.
  Eyebrows are 11px, `0.22em` tracking, uppercase.
- Headline scale: hero `clamp(3.2rem,7.2vw,6.4rem)`, section
  `clamp(2.6rem,5.5vw,4.8rem)`, page `clamp(2.6rem,5.5vw,4.6rem)`.

## Layout

- Max content width 1440px, gutter `--pad`. Sections breathe: 120px vertical
  desktop, 76px mobile.
- Dashboard order: hero (copy + replay) → check marquee → honest numbers
  (KPI strip) → what it does (3 cards) → the lab bench (bento) → method
  (charts, recent runs, scoring margin note) → footer with giant wordmark.
- App views (Suites, Run, Compare, History, Library, Data, Settings) share
  `.page-head`, `.panel`, `.form-grid`, tables and pills. Reuse them; do not
  invent per-view components.

## Motion (`assets/css/motion.css` + `assets/js/motion.js`)

Inspired by the pattern families in the "21 design sites" reference
(Motion, Anime.js, Aceternity UI, Magic UI, React Bits, Land-book) and
implemented as original vanilla code — nothing copied from those libraries.

- **Engine:** Anime.js 3.2.2 (MIT) via jsDelivr CDN, `defer`. It is an
  enhancement only: if the CDN fails, motion.js falls back to the Web
  Animations API, then CSS transitions, then a fully static readable page.
  App logic never depends on it.
- **Animated text:** hero headline splits into words (`data-split`), each
  rising with an Anime.js spring, 75ms stagger. Screen readers get the
  intact sentence via `aria-label`.
- **Reveals:** `[data-anime]` fades up once on scroll; `[data-anime-group]`
  staggers its children 95ms apart (KPI strip, showcase cards, bento).
  Initial hidden state is set by JS only, so no-JS visitors see everything,
  and a 2.6s safety net un-hides anything in view.
- **Spotlight cards:** `.spotlight` tracks the pointer with a soft violet
  radial glow (CSS variables `--mx/--my`). Hover-capable devices only.
- **Border beam:** `.border-beam` runs a travelling highlight around the
  replay panel and the bento CTA (conic gradient + `@property` angle).
  Browsers without `@property` get a static violet edge.
- **Bento grid:** `.bento` — 4 columns desktop, 2 tablet, 1 mobile; the
  illustration cell spans 2×2. Dot-grid texture behind the section, masked
  at the edges.
- **Springs:** primary buttons squash on press and spring back
  (`spring(1,140,9,0)`); hero CTAs stay magnetic (app.js); button hover uses
  an overshoot curve.
- **Reduced motion:** `prefers-reduced-motion` disables the beam, spotlight,
  marquee travel, word split and all reveals in both CSS and JS. Content is
  never gated behind animation.

## Imagery & licences

- Hero/showcase photography: Unsplash (hot-linked, decorative `alt=""` or
  descriptive where informative).
- Illustration: "App benchmarks" by Katerina Limpitsouni via
  [unDraw](https://undraw.co) — free licence, commercial use allowed, no
  attribution required; credited in the footer anyway. Stored locally at
  `assets/img/undraw-app-benchmarks.svg`, accent recoloured `#6c63ff →
  #8b5cf6`. Do not redistribute it as part of an asset pack or use it to
  train models (unDraw licence limits).
- Icons are inline SVG strokes drawn for this project. No icon-font, no
  emoji-as-icon in UI chrome.

## Accessibility floor

Skip link, visible `:focus-visible` violet outline, ARIA labels on nav,
replay scrubber and live regions, 4.5:1 text contrast on charcoal, touch
targets ≥ 42px, full keyboard path through every module, reduced-motion
support. A design change that breaks any of these is not done.

## Do / Don't

- Do: solid violet, serif-italic emphasis, mono readouts, generous spacing,
  one signature visual per section, honest labels.
- Don't: purple-blue gradient washes, glassmorphism everywhere, stock
  "AI brain" imagery, fake metrics, copied component-library code, animation
  that blocks reading, hiding content until JS runs.
