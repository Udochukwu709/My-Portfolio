# Design Audit Report

Portfolio, full page (Hero → footer). Audited 2026-12-10, before any corrections.
Rollback point: `checkpoints/site-v11/` (complete copy of `index.html` and `src/`).

## How this audit was done

- **The rendered site, not the source alone.** The site ran locally on Vite
  (`http://localhost:5173/`) in the app's browser pane. Every section was
  scrolled to and photographed at:
  - 1440×900 desktop;
  - 1280×800 laptop;
  - 768×1024 tablet;
  - 390×844 and 375×812 mobile.
- **Interactions were tested by hand:**
  - Journey hover and tap;
  - keyboard Tab with real key presses;
  - reduced motion (`?motion=reduce`);
  - a no-WebGL load, using an iframe with WebGL switched off;
  - draw calls per second at every section, by instrumenting WebGL.
- **Measurements came from the browser:** computed font sizes, colours and
  tap-target sizes. Contrast ratios were calculated from those colours.
- **UI/UX Design skill (`ui-ux:ui-ux`).**
  - It was invoked, and its full rule set (`references/quick-reference.md`)
    was applied as the checklist. The categories used were accessibility,
    touch, layout, typography, animation and navigation.
  - Its search script could not run on this Mac. The script needs Python 3.10
    or newer; the installed version is 3.9.6. So no database queries were
    made, and every rule quoted here comes from the static rule file.
- **3D Design skill (`3d-design:3d-design`).**
  - It was invoked in review mode.
  - Its taste floor, hero-depth and verify references were applied to the 3D
    scenes, transitions, mobile art direction and reduced-motion states.
  - It is written for building new scroll sites with generated assets. Its
    interview, fingerprint and asset-generation steps do not apply to an
    audit, so they were not used.
- **Original references:** the artwork in `PORTFOLIO ITEMS` (hero blocks,
  globe, handshake, sculpture, mockup).

Screenshots are in [`audit/before/`](audit/before/).

---

## Summary

The site is in good shape where it matters most. The art direction is
consistent: obsidian, warm white and one lime accent. The type is a single
family, so it hangs together. Every 3D scene stops drawing when it is idle or
off screen. Reduced motion and the no-WebGL fallbacks work in every section.

The real weaknesses fall into four groups:

1. **Two visual defects in Creative Technology.** The right forearm is cut off
   by a hard vertical edge on desktop. On a portrait tablet, the laptop
   collides with the description.
2. **The final contact screen.** This is the moment the whole page builds
   towards, yet it is cropped at 1280×800, at tablet size and on phones.
3. **Accessibility fundamentals.**
   - The footer text fails contrast.
   - The footer links and project buttons are too small to tap.
   - Nothing on the page is focusable until the Journey, four screens down.
4. **Hierarchy at the small end of the type scale.** The hero's explanatory
   line and the project descriptions are the least readable text on the page,
   yet they are the text that explains who you are and what you made.

Nothing found needs a redesign.

---

## What already works and must be preserved

- **The hero wall.** It is still at rest, and the cursor triggers displacement
  and ripples. The blocks settle within about a second and then rendering
  stops (0 draw calls while idle, measured). On mobile, a tap sends a ripple.
  The headline stays readable over the texture because of the centred scrim.
- **The scroll story between sections.** The hero wall recedes, and its lines
  re-form as the devices. Fine lines fall onto the wireframe hands, then lead
  into the lime Bézier paths. The globe draws itself in lime, then sinks into
  the dark folds of Design Philosophy. Those folds sink as the sculpture
  gathers. It reads as one continuous piece, and nothing is pinned or
  hijacked: scrolling stays native in both directions.
- **One accent colour, used with discipline.** Lime marks exactly the words
  that matter (Experiences, the intro highlights, SEE / UNDERSTAND / FEEL /
  EXPERIENCE, LIFE) and the interactive project names.
- **Motion behaviour matches the brief:**
  - the hero stays still unless the cursor moves;
  - the handshake is scroll-driven and settles into a stable grip;
  - the globe rotates slowly;
  - the sculpture breathes and responds to the cursor.
- **Rendering discipline.** Measured over 1.5 s while idle:

  | Section in view | Draw calls while idle |
  |---|---|
  | Hero | 0 |
  | Introduction | 0 |
  | Digital Experience | 0 |
  | Visual & Motion | 0 |
  | Creative Technology | 0 |
  | Design Philosophy | 0 |
  | Journey | ~180 per second (the intended rotation) |
  | Have an Idea? | ~60 per second (the intended breathing) |

- **Reduced motion.** Every heading and paragraph is fully visible, the scenes
  render once, and the sculpture is static.
- **No-WebGL fallback.** Every section switches to `.no-webgl` and shows its
  fallback image. Images load only in that case (lazy `data-src`).
- **Semantics.**
  - There is one `h1` and a logical `h2` per section, with project names as
    `h3`.
  - External links say "(opens in a new tab)" to screen readers.
  - Focus rings are visible, lime and offset.
- **No horizontal overflow** at any tested width.
- **No console errors.** There are only three.js deprecation warnings (see
  P-3).

---

## Issues

Type key: **Design** = design flaw · **Bug** = technical bug ·
**Perf** = performance · **A11y** = accessibility · **Pref** = subjective
preference (reported, not necessarily changed).

### Critical

None. Nothing is broken to the point that a visitor cannot read the content
or contact you.

### High

#### H-1 · Creative Technology · the laptop collides with the description on portrait tablets · Bug

- **Problem:** at 768×1024, the laptop lid renders over the second line of
  "Exploring how emerging technologies can create more engaging digital
  experiences." The canvas bleeds 26% upward into the text, and at this width
  the camera puts the lid right at the top of the stage.
  ([09](audit/before/09-creative-768-overlap.jpg),
  [09b](audit/before/09b-creative-768-overlap-zoom.png))
- **Why it matters:** text colliding with artwork is the most visible kind of
  layout error. It happens at the most common tablet size.
- **Fix:** at the stacked tablet layout, give the stage room below the text,
  so the scene starts under the description rather than behind it.
- **File:** `src/sections/creative/creative.css`

#### H-2 · Creative Technology · the right forearm is cut by a hard vertical edge · Design / Bug

- **Problem:** on desktop (1440 and 1280), the right hand's forearm ends in a
  straight vertical line at the canvas's right edge. The left and bottom edges
  fade into the dark through a mask, but the right edge has no fade.
  ([05](audit/before/05-creative-1440.jpg),
  [05b](audit/before/05b-creative-forearm-hard-edge.png))
- **Why it matters:** a clipped limb breaks the illusion of 3D space, and it
  sits beside the stylus, the part of the scene the eye is drawn to.
- **Fix:** add a right-edge fade to the existing mask, so the forearm
  dissolves like the left one.
- **File:** `src/sections/creative/creative.css`

#### H-3 · Have an Idea? · the final contact screen is cropped · Design

- **Problem:**
  - The CTA section is a full 100vh, and the footer adds about 180 px below
    it. So at the end of the page the CTA is pushed up by the footer's height.
  - At 1280×800, "HAVE AN IDEA?" sits about 30 px from the top edge, and the
    top of the sculpture is cut off.
  - At 768 and 390, the sculpture is cut off by the viewport top.
  - ([08](audit/before/08-cta-end-1280x800.jpg),
    [11](audit/before/11-cta-end-390.jpg))
- **Why it matters:** this is the last screen of the portfolio and the only
  place the visitor can act. The 3D skill's rule is that "the close resolves
  and holds". A cropped final frame reads as unfinished.
- **Fix:**
  - Size the CTA so the CTA and the footer fit in one final viewport, and cap
    the sculpture to the height that remains.
  - Finish the CTA's scroll entrance before the footer's recede starts, so the
    two animations don't overlap.
- **Files:** `src/sections/cta/cta.css`, `src/sections/cta/cta.js`

#### H-4 · Footer · white text on the concrete grey fails contrast · A11y

- **Problem:** `#f3f1ea` on `#7a7b79` measures 3.76:1. The text is 15–17 px
  bold, so WCAG AA requires 4.5:1.
- **Why it matters:** this text is the phone number and the WhatsApp link,
  the most important content on the page.
- **Fix:** darken the grey slightly to `#686967`, which gives 4.88:1. It still
  reads as concrete grey and keeps white type.
- **File:** `src/sections/cta/cta.css`

#### H-5 · Footer and Journey · tap targets too small · A11y

- **Problem:**
  - Footer links are 23 px tall, below WCAG 2.2's 24 px minimum and far below
    the 44 px touch guideline.
  - Project names on mobile are 29 px tall.
- **Why it matters:** on a phone these are the only interactive elements.
  Missed taps on "WhatsApp" lose a contact.
- **Fix:** extend the hit areas with padding (without changing the visual
  size or spacing), to at least 44 px on touch screens.
- **Files:** `src/sections/cta/cta.css`, `src/sections/journey/journey.css`

### Medium

#### M-1 · Hero · the explanatory line is too weak · Design

- **Problem:** "Exploring the intersection of design, technology and human
  experiences." is set at 13.2 px (12.5 px on mobile), at 66% opacity, over
  the block texture, and only 17 px below an 80 px headline.
  ([01](audit/before/01-hero-1440.jpg))
- **Why it matters:** it is the only sentence on the first screen that says
  what you do. At its current size it reads like a caption.
- **Fix:**
  - Raise it to about 16–18 px and 78% opacity.
  - Give it a clearer gap below the headline.
  - Keep the same font, colour family and centred composition.
- **File:** `src/sections/hero/hero.css`

#### M-2 · Global · the small end of the type scale is below comfortable reading size · Design / A11y

- **Problem:**

  | Element | Size |
  |---|---|
  | Journey sentence | 13.7 px |
  | Project descriptions | 13.2 px |
  | "Visit site" label | 11.2 px |
  | Service descriptions on mobile | 14.4 px |

- **Why it matters:** the skill's rule is body text of at least 16 px on
  mobile. These are the lines that carry the actual information.
- **Fix:**
  - Raise the floors to 16 px for body and descriptions.
  - Raise the uppercase labels to about 12 px.
  - Desktop sizes change only slightly.
- **Files:** `digital.css`, `visual.css`, `creative.css`, `journey.css`

#### M-3 · Visual & Motion · the composition is top-heavy · Design

- **Problem:** the title and the handshake both sit in the upper ~60% of the
  section. The lower third is empty dark before Creative Technology begins.
  ([04b](audit/before/04b-visual-empty-lower-third-1440.jpg))
- **Why it matters:** it reads as a gap in the page rather than as deliberate
  space. The other two service sections are vertically centred.
- **Fix:** lower the hands within the stage on desktop (a position offset,
  with no change to the 3D model, grip or camera).
- **File:** `src/sections/visual/visual.css`

#### M-4 · Digital Experience · inconsistent tablet layout · Design

- **Problem:** at 768×1024, Digital Experience stays in its two-column
  desktop layout, with small devices floating in a 942 px tall section.
  Visual & Motion and Creative Technology switch to a stacked layout at the
  same size. ([10](audit/before/10-digital-768.jpg))
- **Why it matters:** the three services are one group, and they should
  recompose the same way.
- **Fix:** use the same stacked portrait-tablet layout as its two siblings.
- **File:** `src/sections/digital/digital.css`

#### M-5 · Accessibility and navigation · nothing to focus for four screens · A11y / Design

- **Problem:**
  - There is no navigation and no skip link.
  - The first Tab press jumps from the top of the page to the Journey (scroll
    position 3920 px).
  - The only way to reach contact is to scroll to the very end.
- **Why it matters:** keyboard users can't get to the contact details quickly
  (WCAG 2.4.1). Recruiters who want a phone number have to scroll the whole
  experience.
- **Fix:**
  - Add a "Skip to contact" link that is invisible until it receives keyboard
    focus.
  - A visible persistent contact link would change your design, so it is
    **recommended but not implemented** (see `FINAL_DESIGN_REVIEW.md`).
- **File:** `index.html` and one small rule in `src/style.css`

#### M-6 · No-WebGL fallback · Visual & Motion shows the removed HUD graphics · Design

- **Problem:** without WebGL, the fallback is the original `motion.png`. That
  image includes the concentric circles, HUD marks and orange dot that were
  deliberately removed from the live design.
  ([13](audit/before/13-nowebgl-visual-fallback-hud.jpg))
- **Why it matters:** visitors without WebGL see a direction you rejected.
- **Fix:** save a still of the live wireframe handshake as a new fallback
  image and point to it. The original file is not overwritten.
- **Files:** `index.html`, plus a new file at
  `public/assets/images/visual-handshake.png`

#### M-7 · Page metadata · untitled tab and the Vite logo · Design

- **Problem:**
  - The browser tab says "portfolio".
  - There is no meta description, so a shared link has no summary.
  - The favicon is Vite's purple lightning bolt, the only off-palette colour
    on the site.
- **Why it matters:** the tab and a shared link are the first impression
  before the page even loads.
- **Fix:**
  - Use your own words for the title and description ("Ideas into Experiences"
    and the hero line). No name is invented.
  - Add a new lime-on-obsidian favicon. The old file is kept.
- **Files:** `index.html`, plus a new file at `public/favicon-portfolio.svg`

#### M-8 · Performance · seven live WebGL contexts · Perf

- **Problem:**
  - Each scene has its own renderer, so seven contexts stay alive at once.
  - At DPR 2 the canvases range from 1603×1012 to 2493×1575.
  - Idle rendering is already well controlled.
- **Why it matters:** iOS Safari limits WebGL memory, and many contexts raise
  the risk of a context loss on older phones.
- **Fix:** sharing one renderer between scenes would be an architectural
  rewrite, which is out of scope. This is **recorded, not changed**. Checking
  on a real iPhone is the next step if any scene ever turns blank on a device.

### Low

#### L-1 · What I Do · the service titles use three different sizes · Design

- **Problem:** Digital is 80.6 px, Creative and Journey are 74.9 px, and
  Visual & Motion is 64.8 px.
- **Why it matters:** Visual & Motion is smaller for a reason (it is the
  longest title). Digital being larger than Creative has no reason.
- **Fix:** set Digital to the shared section-title size used by Creative and
  Journey. Keep Visual & Motion optically smaller.
- **File:** `digital.css`

#### L-2 · Journey · the globe is very faint · Pref / Design

- **Problem:** the front-face line opacity is 0.42 on charcoal, so the globe
  barely registers at the default brightness of a laptop.
- **Why it matters:** the brief asks for globe visibility. It should stay a
  background element.
- **Fix:** raise it modestly (front lines 0.52, cage 0.2).
- **File:** `src/scenes/journey/GlobeScene.js`

#### L-3 · Console · three.js deprecation warnings · Bug

- **Problem:** `PCFSoftShadowMap` has been removed. three.js already falls
  back to `PCFShadowMap`, so the warning changes nothing visually.
  `toNonIndexed()` is also called on geometry that is already non-indexed.
- **Fix:** use `PCFShadowMap` directly (an identical result), and only call
  `toNonIndexed()` on indexed geometry. The `THREE.Clock` deprecation still
  works and is left alone.
- **Files:** `DeviceScene.js`, `CreativeScene.js`, `BlockField.js`

#### L-4 · Footer · "Contact" is a paragraph, not a heading · A11y

- **Fix:** make it an `h2` with the same styling, so screen-reader users can
  jump to it.
- **File:** `index.html`

### Subjective (reported, not changed)

- **Journey:** the description appears in the far-right column, about 700 px
  from the project name. That is a long eye journey, but it matches your
  design's hover state, so it is kept.
- **Journey:** three lime project names make the densest lime area on the
  page. It's deliberate (they're the interactive list), and the hover state
  dims the others, so it is kept.
- **Design Philosophy:** it uses 175vh of scroll for one sentence. It reads as
  a deliberate pause before the close, and the text never waits for the
  background, so it is kept.
- **"What I do":** the label appears only above Digital Experience. It
  correctly labels the group of three, so it is kept.

### Content gaps (cannot be fixed without you)

- **Contact options:** the only contact routes are the phone number and
  WhatsApp. There is no email address, LinkedIn, Behance or Dribbble.
  Recruiters and agencies usually expect an email address and at least one
  portfolio profile. None was invented.
- **Worthscope** has no link, as instructed.
