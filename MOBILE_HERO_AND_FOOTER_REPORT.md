# Mobile Hero and Footer Report

Two scoped changes: the Hero is now composed for phones, and Instagram is part of the footer's contact details. The desktop Hero and all other sections are unchanged.

**Git checkpoint:** tag `checkpoint/pre-mobile-hero` on commit `0c583e7` (the version pushed to GitHub). Run `git checkout checkpoint/pre-mobile-hero -- .` to restore it.

**Guidance used:** the UI/UX Design skill: touch-target-size, touch-spacing, viewport-units, horizontal-scroll, focus-states and safe-area-awareness. The skill's search script needs Python 3.10+, and this Mac has 3.9, so the rules were read from its reference file directly. The 3D Design skill's principles (layered depth, separate mobile art direction, visual verification) guided the wall changes.

---

## 1. Issues found

Inspected at 320–430px portrait, phone landscape and desktop. The screenshot tool doesn't capture the live WebGL canvas in an emulated viewport; it shows the fallback poster image instead. To see what phones actually render, each frame was copied from the canvas into the page (a dev-only step, never shipped).

| # | Issue | Where |
|---|---|---|
| H1 | **The headline didn't scale on phones.** Its size was `clamp(2.3rem, min(5.6vw, 11vh), 5.8rem)`. On phones `5.6vw` is under 2.3rem, so the floor applied and every phone from 320px to about 650px got the same 36.8px. "EXPERIENCES." filled 82% of the width at 320px but only 61% at 390px and 55% at 430px, so the headline looked shrunk rather than designed for the screen. | `hero.css` |
| H2 | **The 3D wall lost its look on phones.** The portrait camera was close and wide (fov 58, 8.5 units away) on a 26×36 grid. Each block covered about a quarter of the screen width, and the wall no longer receded into the distance as on desktop. | `BlockField.js` |
| H3 | **Soft facets.** The phone pixel ratio was capped at 1.35, so 3× phones rendered at under half their native resolution, without antialiasing. | `BlockField.js` |
| H4 | **The hero was taller than the screen in landscape.** `min-height: 520px` made it 520px tall in a 390px viewport (844×390), hiding the subtitle and forcing a scroll before the hero was fully visible. | `hero.css` |
| H5 | **The text shade was too narrow on phones.** The desktop shade behind the text (34% × 30%) only covered the middle of the headline on a narrow screen; on the denser wall the outer letters had little shade behind them. | `hero.css` |
| F1 | **Footer focus rings were invisible.** `.footer__mask` uses `overflow: hidden` for the reveal animation, which clipped the 2px outline on the phone and WhatsApp links. | `cta.css` |
| F2 | **Footer tap areas overlapped on touch.** Each link's 44px tap area was taller than its 23px row, so tapping low on one line could open the next one. | `cta.css` |

Already fine, no change needed: the Contact link (44px tap target, clear of the headline at every size), the vertical-scroll behaviour (`touch-action: auto`, passive listeners), and the canvas sizing (ResizeObserver plus camera aspect, no overflow).

## 2. Changes made

### Hero headline and subtitle (`src/sections/hero/hero.css`)
- **Portrait phones** (`max-width: 767px` and portrait):
  - The headline is `clamp(2.2rem, min(12.6vw, 7.4svh), 4.6rem)`, so "EXPERIENCES." spans 82% of the width at every phone width: 40px at 320, 49px at 390, 54px at 430.
  - The `svh` term shrinks it on short screens (35.5px at 320×480).
  - Line height .94, letter spacing −.005em.
  - The wording, the four line breaks and the warm-white and lime colours are unchanged.
- **Subtitle on phones:**
  - `clamp(.98rem, 4.2vw, 1.1rem)` with line height 1.55 and a maximum of 30ch.
  - It wraps to 3 lines at 320px and 2 lines from 360px up.
  - The gap above it is `clamp(1.15rem, 3.2svh, 1.75rem)`.
- **Content padding** is equal at top and bottom (Contact link height + 56px), so the block stays centred and never runs under the Contact link. Sides are `max(20px, 6vw)`.
- **Landscape phones** (`landscape` and `max-height: 540px`):
  - The hero is exactly one screen tall; the 520px floor is removed.
  - Type is sized to the height: `min(5.6vw, 10.6svh)`.
- **Text shade:** wider on phones in both orientations, so the denser wall stays behind readable text.
- Uses `svh`, so the layout doesn't jump when the browser address bar shows or hides.

### 3D background (`src/scenes/hero/BlockField.js`)
- **Phone wall:**
  - Grid raised from 26×36 to 34×46 blocks: smaller blocks, and the wall covers the frame at every aspect ratio.
  - Still 2 draw calls (instanced), no shadows, no MSAA, and still rendered only while an interaction is playing out.
- **Portrait camera:** fov 58 at (2.4, −0.6, 8.5) changed to fov 42 at (9, −1, 12), looking at (−3, 0.3). The wall now recedes to the left in perspective, as on desktop. The obsidian background, the faceted shapes and the lime underglow are unchanged.
- **Phone pixel-ratio cap:** 1.35 → 1.75, the same as desktop, for crisp facet edges without full 3× cost.
- Not changed:
  - the desktop tier: 60×28, shadows, desktop camera;
  - the landscape camera;
  - the cursor behaviour;
  - the scroll exit;
  - reduced motion;
  - the "no motion when idle" rule.

### Touch interaction (verified, unchanged code)
- At rest the wall is a still image. Nothing renders until someone interacts: `animating` stays false at load.
- A tap sends one gentle ripple. A short drag presses the blocks at 60% of the mouse strength. Both settle back to the exact rest pose.
- Listeners are passive, and the hero keeps `touch-action: auto`, so vertical scrolling is never blocked. When the browser takes over a scroll it fires `pointercancel`, which releases the press.
- With reduced motion (`?motion=reduce` or the OS setting), taps are ignored.

### Instagram in the footer
- **Data:** `src/content/contact.js` gains `instagram: { handle: 'UdoPrime01', url: 'https://www.instagram.com/udoprime01/' }`.
- **The link:**
  - `src/sections/cta/cta.js` builds the fourth contact line: an outline Instagram icon in `currentColor` (marked decorative), the text `@UdoPrime01`, and hidden text " on Instagram (opens in a new tab)".
  - Screen readers announce "@UdoPrime01 on Instagram (opens in a new tab)".
  - The link has `target="_blank"` and `rel="noopener noreferrer"`. It is only built for an `https://instagram.com/` address.
- **Fallback:** `index.html` has the same markup in the static footer, for when JavaScript is off.
- **Styles** (`src/sections/cta/cta.css`):
  - Same Space Grotesk 700, size and colour as the other lines.
  - On hover or focus the underline grows under the handle only, and the icon tilts 8°. Both are off with reduced motion.
- **Focus rings (all footer links):** drawn around the text, and the reveal mask stops clipping while a link has keyboard focus. This fixes F1 for the phone and WhatsApp links as well.
- **Touch screens only** (`pointer: coarse`): rows sit 44px apart, so tap areas meet without overlapping (fixes F2). The "Contact" label keeps the same rhythm, so all four lines stay evenly spaced as in the original artwork. Desktop spacing is unchanged.
- No other social accounts were added.

## 3. Viewports tested

| Viewport | Headline | "EXPERIENCES." width | Subtitle lines | Horizontal overflow | Contact vs headline |
|---|---|---|---|---|---|
| 320 × 568 | 40.3px | 82% | 3 | none | clear |
| 320 × 480 (short) | 35.5px | — | 3 | none | clear |
| 360 × 740 | 45.4px | 82% | 2 | none | clear |
| 375 × 667 | 47.3px | 82% | 2 | none | clear |
| 375 × 812 (touch emulation) | — | — | — | none | clear |
| 390 × 844 | 49.1px | 82% | 2 | none | clear |
| 390 × 664 (address bar shown) | 49.1px | 82% | 2 | none | clear |
| 414 × 896 | 52.2px | 82% | 2 | none | clear |
| 430 × 932 | 54.2px | 82% | 2 | none | clear |
| 568 × 320 (landscape) | 31.8px | — | 2 | none | clear; hero = 320px |
| 667 × 375 (landscape) | 37.4px | — | 2 | none | clear; hero = 375px |
| 844 × 390 (landscape) | 41.3px | — | 2 | none | clear; hero = 390px (was 520) |
| 1440 × 900 (desktop) | 80.64px (unchanged) | — | 2 | none | clear |

**Safe areas:**
- The page doesn't set `viewport-fit=cover`, so iOS keeps all content clear of the notch, Dynamic Island and home indicator.
- Adding it would affect every section, so it was left out.
- The Contact link already includes `env(safe-area-inset-*)` in case it is ever turned on.

## 4. Other checks
- **Desktop:** the headline (5.6vw), shade, grid (1680 blocks), camera and cursor ripples are unchanged.
- **Footer:**
  - Checked on desktop (mouse) and at 375 and 390px.
  - Hover underlines the handle.
  - Pressing Tab moves from WhatsApp to Instagram and shows a ring around the text.
  - Tap areas are exactly 44px and don't overlap.
- **Instagram:** the address opens the profile; the page title reads "(@udoprime01) • Instagram".
- **Production build** (`npm run build`, then `vite preview`):
  - It builds, and scrolling the whole page at 320px gives no horizontal overflow.
  - Every request returns 200, including both GLB hand models.
  - The only console message is the existing `THREE.Clock` deprecation warning.

## 5. Screenshots (`audit/mobile-hero/`)
- **Phone heroes:**
  - `hero-320x568.jpg`, `hero-360x740.jpg`, `hero-375x667.jpg`
  - `hero-390x844.jpg`, `hero-414x896.jpg`, `hero-430x932.jpg`
- **Landscape and desktop heroes:** `hero-landscape-667x375.jpg`, `hero-desktop-1440x900.jpg`
- **Footer:** `footer-375x812-touch.jpg`, `footer-desktop-hover.png`, `footer-desktop-focus.png`
- **How the hero shots were taken:** the live canvas frame was copied into the page (see §1). The 360, 375 and 414px shots were taken just before the phone pixel-ratio cap moved from 2 to 1.75; the composition is identical.

## 6. Still to do
- **Test on a real phone.** Emulation covers layout, but GPU speed, the iOS address bar and touch feel need a real device. Open the Vercel preview on an iPhone and an Android phone.
- **Nothing is committed or pushed.** To publish, commit these changes and push to `main`; Vercel will redeploy.
