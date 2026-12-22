---
description: Editorial, design-system, licensing, audio, 3D-booklet, and WebGL guardrails for the Save as Font longread.
---

# Save as Font Longread — Project Rules

## 1. Design System & Editorial Copy
- Treat `DESIGN_SYSTEM.md` as the source of truth.
- Use **only** `'Nunito Variable'` (`--font-body`) for UI and body text. Never use `monospace` anywhere.
- Apply `font-variant-numeric: tabular-nums` to years, counters, and slider values.
- **No trailing period** at the end of `.editorial-copy` paragraphs (keep internal periods between sentences).
- Register `.is-dark` theme tokens for every new interactive card in `src/styles/tokens.css`.
- Use uniform tool credits: `Name © YYYY Author` (append `· Музыка: OMFG — Hello` when using the built-in track).

## 2. Authentic Fonts & Copyright
- Never fabricate or procedurally approximate glyphs when authentic font files or master outlines exist in `../fonts/` or `public/fonts/title/`.
- **No unauthorized font downloads**: Commercial and trial fonts (e.g., Goertek, Phase, Exposure, Segmentor trials) must NEVER expose a download link/button (pass `hideDownload` to `TypeTester`). Open-license/free fonts (OFL, käik) may include downloads; user-created PNG/SVG exports are allowed.
- When using variable italic `@font-face` cuts, pass `fontStyle: 'italic'` on `TypeTesterCut` so browsers match the real italic font without faux-oblique synthesis.

## 3. Audio-Reactive Tools
- Use built-in browser Web Audio (`public/audio/omfg-hello.mp3` + `src/lib/useAudioReactive.ts`) with attribution `Музыка: OMFG — Hello`. Do not prompt for microphone or tab-capture permissions.
- Drive axes from authentic frequency-band physics (independent bands/adaptive normalization, no global-volume bleed across unrelated sliders) and always include manual slider controls.

## 4. Media Cutouts & 3D Booklets (`Book3D`)
- Preserve full photographic framing; never distort or crop artwork unintentionally.
- When preparing 3D booklet/book textures from studio photos, cleanly strip studio backgrounds, cast shadows, spine V-notches, and angled side page-stack edges (e.g., per-page quad / dual-page quad unwarping), and visually inspect every generated `.webp` before wiring it in.
- Use `Book3D` with `binding: 'brochure'` for thin flush-trimmed zines and standard hardcover + real `pageNumber` values for thick multi-page books.

## 5. Interactive UX & Performance
- Interactive builders: support live-reactive drag reordering (no decorative handle icon; left = higher layer) and atomic `Cmd+Z` undo snapshots (do not push per-pixel color-picker drag frames onto undo history).
- Gate global `pointermove` listeners and `requestAnimationFrame` loops with `IntersectionObserver` so off-screen/settled components idle at `0 fps`.
- Never place `backdrop-filter: blur(...)` on HUD overlays pinned inside live WebGL stages (e.g. `HyphaTester`); keep `SiteHeader`'s Käik frosted glass bar (`backdrop-filter: blur(1rem)`) intact. Prefer opaque WebGL buffers (`alpha: false`), capped DPR (`<= 1.25–1.5`), back-face culling (`FrontSide`), and worker-baked heavy procedural geometry/displacement.

## 6. Verification
- Run `npm run typecheck && npm run build` inside `longread/`.
- Verify live in browser on `http://localhost:5174` (`5173` serves `catalog/`, not `longread/`).
