# Final Design Review

This follows [`DESIGN_AUDIT_REPORT.md`](DESIGN_AUDIT_REPORT.md), and every
corrected item below was re-tested in the rendered site.

- **Rollback point:** `checkpoints/site-v11/`, taken before any change. To
  undo everything, copy its `index.html` and `src/` back to the project root.
- **After screenshots:** [`audit/after/`](audit/after/).
- **Before screenshots:** [`audit/before/`](audit/before/).

## Problems found and corrections made

| ID | Problem | Correction | Verified |
|---|---|---|---|
| H-1 | Creative Technology: on a portrait tablet the laptop overlapped the description | The scene starts below the text on portrait tablets | 768×1024: lid clear of the text ([after/09](audit/after/09-creative-768-clear.jpg)) |
| H-2 | Creative Technology: right forearm cut by a hard vertical edge | The mask now fades both sides, so the forearm dissolves like the left one | 1440: no edge ([after/05b](audit/after/05b-creative-forearm-fades.png)) |
| H-3 | Final contact screen cropped (sculpture and title) | See below | See below |
| H-4 | Footer contrast 3.76:1 (fails AA) | Concrete grey deepened from `#7a7b79` to `#686967`: 4.88:1, white type kept | Computed background `rgb(104,105,103)` |
| H-5 | Footer links 23 px tall, project titles 29 px | See below | See below |
| M-1 | Hero line too small (13 px at 66% opacity) and too close to the headline | 16.6 px at 80% opacity, balanced over two lines, clearer gap | 1440 and 390 ([after/01](audit/after/01-hero-1440.jpg), [after/14](audit/after/14-hero-390.jpg)) |
| M-2 | Descriptions at 13–14 px | See below | Measured on the page |
| M-3 | Visual & Motion top-heavy, with an empty lower third | Hands lowered within the stage (position offset only; model, grip and camera untouched) | 1440 ([after/04](audit/after/04-visual-1440-balanced.jpg)) |
| M-4 | Digital Experience didn't stack on portrait tablets, unlike its two siblings | Same stacked layout and breakpoint as Visual & Motion and Creative Technology; the scroll animation rebuilds if the tablet rotates | 768×1024 ([after/10](audit/after/10-digital-768-stacked.jpg)) |
| M-5 | Nothing focusable for four screens; no route to contact | Persistent Contact link (see below); it replaced the skip link added earlier | See below |
| M-6 | No-WebGL fallback showed the removed HUD circles | New fallback rendered from the live wireframe handshake (completed grip, transparent background) | Live site with WebGL turned off ([after/13](audit/after/13-nowebgl-visual-fallback-new.jpg)) |
| M-7 | Tab title "portfolio", no description, Vite's purple favicon | See below | Tab shows the new title |
| L-1 | Digital title larger than the other service titles | Digital uses the shared section-title size (74.9 px at 1440, the same as Creative Technology and The Journey) | Measured |
| L-2 | Globe barely visible | Front lines 0.42 → 0.52, cage 0.16 → 0.2; still a background element | 1440 ([after/06](audit/after/06-journey-1440.jpg)) |
| L-3 | three.js console warnings | `PCFShadowMap` used directly (the same result as before); `toNonIndexed()` only on indexed geometry | Two of the three warnings are gone (see below) |
| L-4 | "Contact" was a paragraph | Now an `h2`, styled exactly as before | In the HTML |

**H-3 · the final contact screen.**

- **Correction:**
  - The CTA and the footer now share the last viewport. The CTA height is the
    viewport minus the measured footer height.
  - The sculpture is capped to the space that remains.
  - The scroll entrance now finishes exactly where the footer recede begins,
    so the two never overlap.
- **Verified:**
  - Final screen whole at 1440, 1280×800, 768, 390 and 375
    ([after/08](audit/after/08-cta-end-1440.jpg),
    [08b](audit/after/08b-cta-end-1280x800.jpg),
    [11](audit/after/11-cta-end-768.jpg),
    [11b](audit/after/11b-cta-end-390.jpg),
    [11c](audit/after/11c-cta-end-375.jpg)).
  - The entrance reaches 1 before the recede starts (measured at seven scroll
    positions).

**H-5 · tap targets.**

- **Correction:**
  - Footer links: hit areas extended with padding and no visual change. They
    are 35 px tall with a mouse and 45 px on touch screens.
  - Journey: on touch screens the whole 61 px row opens a project, not just
    the title.
- **Verified:**
  - Footer link heights measured: 35 px desktop, 45 px touch.
  - A simulated touch tap on a row's padding opened Worthscope
    ([after/15](audit/after/15-journey-390-row-tapped.jpg)).

**M-2 · description sizes.**

- **Correction:**
  - Service and project descriptions: minimum 16 px.
  - Journey sentence: 14.4 px, still two lines.
  - "Visit site" label: 12 px.
- **Verified:** 16 px at 1440 and on mobile, measured on the page.

**M-5 · route to contact (added after your approval).**

- **Correction:** a small persistent "Contact" pill, top right, aligned to the
  section gutter.
  - It has a lime dot and is 44 px tall.
  - It steps aside while the footer is on screen.
  - Clicking it scrolls to the contact details (smoothly, or instantly under
    reduced motion) and moves focus there.
  - It is the first Tab stop, so it replaces the "Skip to contact" link added
    earlier.
- **Verified:**
  - At 1440: click → scrolled to the end, focus on the footer, pill hidden.
  - At 390: no overflow, 44 px target, 19 px from the edge.
  - Reduced motion: the jump is instant and there are no transitions.
  - Real key press: the first Tab focuses it, with a lime ring.

**M-7 · page metadata.**

- **Correction:**
  - Title: "Ideas into Experiences | Portfolio".
  - Meta description written from your own copy.
  - Theme colour set.
  - New lime-on-obsidian diamond favicon (after the hero blocks).
- **Verified:** the tab shows the new title, and the favicon file is served.

**L-3 · console warnings.** Now that the warning count is lower, only the
`THREE.Clock` deprecation notice remains. It is harmless.

## Files modified

**Changed** (compared against `checkpoints/site-v11/`):

| File | What changed |
|---|---|
| `index.html` | Title, meta description, theme colour, favicon link, persistent Contact link, footer `h2` and `tabindex`, new handshake fallback path |
| `src/style.css` | Contact link style |
| `src/main.js` | Contact link behaviour (hide over the footer, scroll, focus) |
| `src/sections/hero/hero.css` | Hero line size, opacity and spacing |
| `src/sections/digital/digital.css` | Shared title size, description size, stacked portrait-tablet layout |
| `src/sections/digital/digital.js` | Stacked breakpoint and rotation rebuild |
| `src/sections/visual/visual.css` | Stage offset, description size |
| `src/sections/creative/creative.css` | Mask fade on both sides, tablet spacing, description size |
| `src/sections/journey/journey.css` | Sentence, description and label sizes; note width |
| `src/sections/journey/journey.js` | Whole-row tap on touch screens |
| `src/sections/cta/cta.css` | Final-screen sizing, footer grey, footer hit areas, heading reset |
| `src/sections/cta/cta.js` | Footer height measured, entrance timing |
| `src/scenes/journey/GlobeScene.js` | Line opacity |
| `src/scenes/creative/CreativeScene.js`, `src/scenes/digital/DeviceScene.js`, `src/scenes/hero/BlockField.js` | Warning fixes only, with an identical render |

**New** (no existing asset was overwritten):

- `public/favicon-portfolio.svg`
- `public/assets/images/visual-handshake.png` (1100×901, 592 KB, used only
  without WebGL)
- `DESIGN_AUDIT_REPORT.md`, `FINAL_DESIGN_REVIEW.md`, `audit/`
- `checkpoints/site-v11/` and `checkpoints/site-v12/` (before the Contact link)

**Unchanged on purpose:**

- All 3D models, grips, camera framing and the motion timelines inside the
  scenes.
- Every piece of copy.
- The Space Grotesk scoping (still per section, never set on `body`).
- The hero's no-idle-motion behaviour.

## Final QA results

- **Sections render** at 1440×900, 1280×800, 768×1024, 390×844 and 375×812.
- **No horizontal overflow** at any of those sizes. Checked section by section
  at 375.
- **Both scroll directions.** Sampled at six positions down and back up:
  - the hero headline, handshake, Philosophy and CTA states return to their
    start values;
  - the CTA reveal and recede are symmetric.
- **3D scenes:**
  - all seven render;
  - idle drawing is still limited to the globe's rotation and the sculpture's
    breathing;
  - the hero, devices, handshake, hands and Philosophy draw 0 frames while
    idle.
- **Interactions:**
  - Journey hover (desktop) and whole-row tap (simulated touch);
  - the Contact link, keyboard focus rings and the CTA link were tested;
  - links point to `https://wa.me/2348037241201`, `tel:08037241201`,
    `https://houseofheroz.com/` and `https://bibleinthealphabet.com/`;
    Worthscope shows "Coming soon".
- **Reduced motion (`?motion=reduce`):** every heading, paragraph and link in
  all nine regions is fully visible, and the sculpture rendered one frame.
- **No WebGL:** every section shows its fallback. Visual & Motion now shows the
  new handshake still.
- **Console:** no errors. One deprecation warning (`THREE.Clock`) remains.
- **Build:** `vite build` succeeds.
- **Checkpoints:** all eleven verify with 0 checksum failures (handshake-v1 and
  site-v3 to site-v11).
- **Against your original references:**
  - the hero still matches the block-wall artwork's palette and density;
  - the Journey globe, handshake and sculpture keep the forms of your images;
  - no new colours were introduced (the only purple, the Vite favicon, is
    gone).

## Remaining limitations

- **Seven WebGL contexts.** Each scene still has its own renderer. Idle
  rendering is controlled, but on older iPhones many contexts can risk a
  context loss. Moving to one shared renderer is an architectural change and
  was not done. Test on a real iPhone; if a scene ever turns blank, that is
  the cause.
- **Not tested on a real phone.** Touch was tested by simulation in the
  browser pane, which can't reproduce iOS Safari's GPU memory limits or real
  touch scrolling.
- **Frame rate.** The browser pane throttles itself when it isn't focused, so
  frame-rate numbers were only reliable while it was focused. Measured there,
  the page holds about 60 fps.
- **`THREE.Clock` deprecation.** It works today. Replace it when three.js is
  next upgraded.
- **The Journey description in its far-right column** is kept as designed (see
  the audit's subjective notes).

## Outstanding issues that need you

1. **Contact routes.** Only the phone number and WhatsApp exist. An email
   address and at least one portfolio profile (LinkedIn, Behance or Dribbble)
   would help recruiters and agencies. Add them to `src/content/contact.js`
   and the footer, and nothing else needs to change. None was invented.
2. **Your name in the page title.** The title uses your headline because the
   site never states your name. If you want your name in browser tabs and
   search results, give me the exact wording.
