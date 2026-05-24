# Parchment — Implementation Guide for Cursor

This document describes how to implement the **Parchment** design direction
(Alt 2 from the design exploration) in the existing Angular 21 frontend.
The visual spec lives next to this file at
`docs/parchment-mockup.html` — open it in a browser as the source of truth
while implementing.

## 1. How to hand this off to Cursor

1. Open this repo in Cursor.
2. Open `docs/parchment-mockup.html` in a browser side-by-side with Cursor
   so the agent (and you) can reference the exact layout.
3. Attach the following files as context to the Cursor chat (drag into the
   chat box, or `@` them):
   - `docs/parchment-mockup.html` — the visual spec
   - `docs/parchment-implementation-guide.md` — this file
   - `frontend/src/styles.css` — global styles to replace
   - `frontend/src/app/pages/library-page.component.ts`
   - `frontend/src/app/pages/reader-page.component.ts`
   - `frontend/src/app/pages/upload-page.component.ts`
   - `frontend/src/app/app.component.html` and `app.component.css`
4. Use a prompt like:

   > Implement the Parchment design from `docs/parchment-mockup.html` in the
   > Angular frontend. Start by porting the design tokens from section 2 of
   > `parchment-implementation-guide.md` into `src/styles.css`, then rebuild
   > the three pages (Library, Reader, Upload) and the app shell to match.
   > Keep the existing Angular routing and stores; only change templates and
   > styles. Work page by page and show me each before moving on.

5. Review each page as Cursor produces it. Compare visually against the
   mockup screens at 1100×760.

## 2. Design tokens — drop into `src/styles.css`

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=JetBrains+Mono:wght@400;500&display=swap');

:root {
  /* Surfaces */
  --bg:         oklch(0.15 0.008 70);
  --panel:      oklch(0.19 0.010 70);
  --panel-hi:   oklch(0.23 0.012 70);
  --line:       oklch(0.30 0.012 70);
  --line-soft:  oklch(0.25 0.010 70);

  /* Text */
  --text:       oklch(0.95 0.015 80);
  --mute:       oklch(0.72 0.020 75);
  --dim:        oklch(0.55 0.020 75);

  /* Accent (warm amber) */
  --accent:      oklch(0.80 0.12 70);
  --accent-deep: oklch(0.62 0.13 55);
  --accent-soft: oklch(0.80 0.12 70 / 0.12);

  /* Type */
  --serif: 'Source Serif 4', 'Iowan Old Style', Georgia, serif;
  --sans:  'Inter', system-ui, sans-serif;
  --mono:  'JetBrains Mono', ui-monospace, monospace;

  /* Radii */
  --r-sm: 3px;
  --r-md: 4px;
  --r-lg: 6px;

  /* Spacing scale (use multiples of 4) */
}

html, body {
  background: var(--bg);
  color: var(--text);
  font-family: var(--sans);
  margin: 0;
}
```

## 3. App shell (`app.component.html` / `.css`)

- Header height: `~64px`, padding `22px 36px 18px`, `border-bottom: 1px solid var(--line)`.
- Brand: `"Bilingual Reader"` in `var(--serif)`, italic, 22px, weight 600, letter-spacing `-0.5px`. Next to it: pill `EN · ES` — 11px uppercase, letter-spacing 1.5px, color `var(--dim)`.
- Nav links: 13px, color `var(--mute)`, active link uses color `var(--accent)` with a 1px bottom border in `var(--accent)`, font-weight 500.
- Avatar circle: `28×28`, rounded, `var(--panel-hi)` bg, `1px solid var(--line)`, 11px bold initials.

## 4. Library page

Layout: 2-column card grid, 18px gap, `padding: 32px 36px`.

**Header row**
- Left: eyebrow `Your shelf` (11px uppercase, letter-spacing 2px, `var(--dim)`), then `<h1>` serif 36px semibold letter-spacing -0.6px, with a trailing count `· N` in italic `var(--dim)`.
- Right: filter tabs `All / Reading / Finished / Processing` — 12px, active tab has `var(--accent)` color and 1px accent bottom border. Then a primary `New book` button: `var(--accent)` bg, `var(--bg)` text, 4px radius, 7px/14px padding, with a `+` icon.

**Book card** (`.card`)
- `var(--panel)` bg, `1px solid var(--line-soft)`, 6px radius, 20px padding, flex row, 18px gap, min-height 180px.
- **Spine** (left): 52px wide, 136px tall, 2px radius, diagonal-gradient fill tinted per book (hue shift by book id). Rotated -90deg serif title inside at 9px, bottom-left.
- **Body** (right): meta row (pill `Ready`/`Processing` 10px uppercase, bullet separator, page count), serif title 18px semibold, serif italic author line, then at the bottom: progress row (`N% read` / `last read`, 11px dim, tabular-nums) and a 1px progress bar with a 3px accent overflow on top.
- Actions: `Continue reading →` in `var(--accent)`, then a muted `Details` link.

The store already has `books()`, `loading()`, `readyCount()`. Just re-template
around them. Keep router links intact (`/books/:id`, `/reader/:id`, `/processing/:id`).

## 5. Reader page

- **Header** (`~78px`): chapter eyebrow + serif book title + italic by-author; on the right: `Layers:` followed by two toggle pills (`Spanish` on, `Pronunciation` off) and an `Aa` tool pill.
- **Progress rail** at the very top of the body — `1px` `var(--line-soft)` with an accent fill for current progress.
- **Paragraph** (`.para`):
  - Left gutter 50px: `§ NNNN` in 10px letter-spaced sans dim.
  - Right: EN in serif 17px, line-height 1.75. Optional IPA line in mono 11px dim. ES in serif italic 15px, line-height 1.7, color `var(--accent)`, padded-left 14px with a 1px `var(--accent-soft)` left border.
  - 24px vertical padding, `1px solid var(--line-soft)` divider.
- **Footer** (`~38px`): panel bg, paragraph range on left; progress saved indicator + accent `N% read` on right.

Keep the existing `ReaderStore` — don't change its signatures. The EN/ES
paragraph data shape already works; just render the ES block under each EN
block.

## 6. Upload page

Two columns, 40px gap, 44px/36px page padding.

- **Left rail** (260px): eyebrow `Add to shelf`, then a big serif headline `A new book, in two tongues.` (30px semibold, -0.5px letter-spacing, 1.15 line-height). Below it, a serif-italic lede paragraph. At the bottom, a `What we support` block (top border `var(--line-soft)`, 12px dim copy).
- **Right column** (up to 560px wide):
  - **Drop zone**: 1px dashed `var(--accent)`, 4px radius, `var(--panel)` bg, 40×28 padding, centered — 52×52 round accent-soft icon bubble, serif title `Drop your PDF here`, hint line with `choose from your computer` as an underlined accent link.
  - **Defaults list**: eyebrow `Defaults for this book`, then rows separated by 1px `var(--line-soft)` dividers. Each row has serif-label + sub-copy on the left and a right-aligned state indicator (10px dot filled accent when on).
  - **Footer row**: serif-italic processing estimate on the left, `Begin upload →` accent button on the right.

## 7. Icons

Mockup uses simple 1.5px stroke icons inline (see SVGs in
`parchment-mockup.html`). Either keep them inline or add a tiny `<app-icon>`
component that maps names to SVG paths. No icon library needed.

## 8. Acceptance checklist

- [ ] Dark background (`--bg`) everywhere; no white surfaces.
- [ ] Reading content is `Source Serif 4`; UI copy is `Inter`; numeric/monospaced is `JetBrains Mono`.
- [ ] Amber accent used sparingly: primary buttons, active states, ES translation text, progress fills.
- [ ] Library uses the spine card — not a plain PDF tile.
- [ ] Reader: EN/ES stacked (not side-by-side), ES has the left accent rule.
- [ ] Upload is a single compact form, not a wizard.
- [ ] All three pages work at 1100px width without horizontal scroll; responsive shrink acceptable below.
- [ ] Existing Angular stores (`LibraryStore`, `ReaderStore`, `ProcessingStore`) untouched — only templates + styles changed.
