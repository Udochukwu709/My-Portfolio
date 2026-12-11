# Responsive Design Report

- **Date:** 10 December 2026.
- **Rollback point:** `checkpoints/site-v13/`, the approved site before this
  pass. To undo it, copy that folder's `index.html` and `src/` back.
- **Screenshots:** [`audit/responsive/`](audit/responsive/).

## How this was tested (and what it does not cover)

**Browser emulation only.** Every size below was rendered in the Claude
desktop app's built-in browser, a Chromium engine, with an emulated viewport.
For each size, the page was:

- measured for horizontal overflow and off-screen text;
- measured for text colliding with each 3D stage;
- screenshotted section by section.

**Touch was simulated.** Touch input was simulated with touch pointer events.

**Not tested:**
- **Real phones and tablets.** No physical iPhone, iPad or Android device was
  used.
- **Other browsers.** No Safari, Firefox or Edge. Their compatibility was judged
  from the code only (see the browser section).

Treat both of those as still to be tested.

## Sizes tested

| Group | Sizes (width × height) |
|---|---|
| Small phones | 320×640, 360×740, 375×812 |
| Phones | 390×844, 414×896, 430×932 |
| Phones turned sideways | 568×320, 667×375, 844×390 |
| Tablets | 600×960, 768×1024, 820×1180, 1024×1366 (portrait), 1024×768 (landscape) |
| Laptops and desktops | 1280×720 (short laptop), 1280×800, 1366×768, 1440×900, 1600×900, 1920×1080 |
| Large display | 2560×1440 |

At every one of these sizes:

- **Overflow:** no horizontal scrolling, and no heading, paragraph, link or
  project name extends past the screen edge.
- **Overlap:** no service description overlaps its 3D scene, and the CTA title
  never overlaps the sculpture.

## What was already sound (kept as is)

- **Layout system.** Sections already use grid and flex layouts, fluid
  `clamp()` type and spacing, and a shared 1560 px content column. Large
  screens therefore centre the content instead of stretching it: at 2560 px it
  keeps the 1440–1600 px proportions.
- **3D canvas sizing.** Every 3D canvas is sized by a `ResizeObserver` on its
  own container. Camera aspect and canvas size follow it.
- **Pixel density.** Every renderer caps it: 2 on desktop, and 1.5–1.75 on
  phones.
- **Off-screen scenes.** Every scene pauses when off screen.
- **Phone fonts.** Fonts on phones are recomposed rather than shrunk: larger
  words on fewer per line, for example in the Philosophy statement and the
  project names.
- **Touch handling.**
  - All pointer listeners are passive, and no canvas blocks page scrolling (no
    `touch-action: none` anywhere).
  - The hero gives a ripple on tap.
  - The Journey list is tap-to-reveal, and the whole row is tappable.
  - The desktop cursor behaviour is unchanged. The hero still stays still until
    touched.
- **No WebGL.** Every section has a still image or CSS fallback, so a device
  without WebGL still gets the whole page.

## Problems found and corrections

| # | Problem (where it showed) | Correction | Re-tested |
|---|---|---|---|
| R-1 | **Sideways phones narrower than 768 px got the stacked phone layout.** At 667×375 the Digital, Visual and Creative scenes were each about 500 px tall under their text, on a 375 px screen, so text and devices were never on screen together ([before](audit/responsive/16b-landscape-phone-667x375-digital-BEFORE.jpg)) | The stacked layout is now for portrait screens up to 1100 px wide, plus anything narrower than 540 px. Sideways phones get the side-by-side composition, which fits a short, wide screen. The breakpoint is shared by all six sections (CSS and JS), so they still switch together and rebuild their scroll animations when the phone rotates | 568×320, 667×375 and 844×390: text beside the devices, no overlap ([after](audit/responsive/16-landscape-phone-667x375-digital-AFTER.jpg), [568](audit/responsive/19-landscape-phone-568x320-digital.jpg)). Portrait phones and tablets are unchanged |
| R-2 | **The final contact screen on short sideways screens.** The CTA tried to share one screen with the footer and kept a 560 px minimum, so on a 390 px-tall screen the title and sculpture were cut ([before](audit/responsive/18b-landscape-phone-844x390-cta-BEFORE.jpg)) | On landscape screens up to 560 px tall, the CTA takes a full screen. The sculpture is sized from the screen height, beside the title, and the footer follows below | 844×390, 667×375 and 568×320: whole sculpture and title ([after](audit/responsive/18-landscape-phone-667x375-cta-AFTER.jpg)) |
| R-3 | **Hero on short screens.** The headline sized itself by width only, so on sideways phones the subtitle sat against the bottom edge | The headline size is also capped by height (`min(5.6vw, 11vh)`). Desktop sizes are unchanged: the height cap only applies when a screen is wide and short | 667×375 ([after](audit/responsive/15-landscape-phone-667x375-hero.jpg)); 1440×900 unchanged |
| R-4 | **The Contact pill covered headings on small screens.** It is fixed top right, and on phones, tablets and sideways phones it sat over titles as they scrolled past (for example "Visual & Motion" at 667×375) | See below | See below |
| R-5 | **Contact pill on large displays.** It hugged the screen edge while the content column ended 500 px further in | It now lines up with the right edge of the 1560 px content column | 2560: pill right edge 2053 px, the same as the content |
| R-6 | **Notched phones.** The pill ignored safe areas | The pill adds the safe-area insets to its offset | Code reviewed; no notch to emulate |
| R-7 | **Contact pill on 320 px phones.** It was slightly large there | Tighter padding and 13 px type below 360 px. It keeps its 44 px tap height | 320×640 |

**R-4 · the pill on small screens.**

- **Correction:** on screens up to 1100 px wide, or 560 px tall, the pill now
  tucks away while scrolling down. It comes back on any scroll up, near the
  top, or on keyboard focus. Desktop keeps it always visible.
- **Re-tested:**
  - 667×375: hidden while scrolling down, back on scroll up.
  - 1440×900: always visible.

## 3D review (with the 3D Design skill's verification checklist)

- **Framing:** all seven scenes were viewed at every size above. Nothing is
  cropped or off-centre.
  - **Devices:** the devices keep their layered composition beside the text,
    and stack under it on portrait screens.
  - **Handshake:** both forearms are whole.
  - **Creative scene:** the stylus stays on the tablet in the right hand, and
    the lime path is visible.
  - **Globe:** it is set to the right and kept at 75% opacity on phones.
  - **CTA sculpture:** it never covers the CTA.
- **Resizing:** the scenes follow window resizing and rotation (live resize
  tested between all sizes without reloading).
- **Pixel density:** capped, as listed above; no change needed.
- **Renderer count:** not changed. There are still seven WebGL renderers, one
  per scene. I didn't add any, but merging them would mean rebuilding every
  scene. On older iPhones this many can make a scene go blank, which is the
  main thing to check on a real device.

## Accessibility and reduced motion

- **Reduced motion (`?motion=reduce`) at 390×844:** every heading, paragraph
  and link in all nine regions is fully visible, and nothing scrolls sideways.
- **Pill transitions:** the pill's show and hide has no transition under
  reduced motion.
- **Focus and tap targets:** focus rings and the 44 px pill target are
  unchanged.

## Browser compatibility (judged from code, not tested)

- **Viewport units:** `svh` always has a `vh` fallback line before it.
- **`clamp()`, `min()`, `max()`, `env()` and `aspect-ratio`:** all are
  supported by current Safari, Chrome, Firefox and Edge.
- **Fixed and sticky positioning:** the fixed pill and the sticky Philosophy
  stage use standard positioning.
- **Fonts:** Space Grotesk loads with a system-font fallback.
- **WebGL:** if WebGL is unavailable, each section shows its fallback (tested
  earlier by turning WebGL off).

## Files modified (compared against `checkpoints/site-v13/`)

| File | Change |
|---|---|
| `src/sections/{digital,visual,creative,journey,philosophy,cta}/*.css` and `*.js` | Shared stacked breakpoint: portrait ≤1100 px, or narrower than 540 px |
| `src/sections/cta/cta.css` | Short-landscape CTA layout |
| `src/sections/hero/hero.css` | Headline also capped by height |
| `src/style.css` | Pill: content-column alignment, safe areas, small-phone size |
| `src/main.js` | Pill tucks away while scrolling down on compact screens |

Content, fonts, colours, models and desktop interactions are unchanged. The
build passes, and all checkpoints verify.

## Remaining limitations

1. **Real devices and other browsers.** Nothing was tested on a physical phone
   or tablet, or in Safari, Firefox or Edge. Test on a real iPhone first (iOS
   Safari is the most likely to differ).
2. **Seven WebGL renderers.** See the 3D review.
3. **Sideways phones are scroll-through.** The service sections are about
   620 px tall on a 375 px-tall screen. Each still fits its text and devices on
   one screen when scrolled to it, but the page is longer there.
4. **Font scoping.** This brief says Space Grotesk is for the Hero only. You
   approved it for every section earlier, though, and the live site uses it
   that way, scoped per section. I didn't change any fonts. Tell me if you want
   other sections back on a different font.
