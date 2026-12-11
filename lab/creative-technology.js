// Lab: Visual & Motion Design → Creative Technology. Not on the main site
// until approved.
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initVisual } from '../src/sections/visual/visual.js';
import { initVisualExit } from '../src/transitions/visual-exit.js';
import { initCreative } from '../src/sections/creative/creative.js';

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
const reduced = () => forceReduced || motionQuery.matches;

const visualEl = document.getElementById('visual-motion');
const [visual, creative] = await Promise.all([
  initVisual(visualEl),
  initCreative(document.getElementById('creative-technology')),
]);
const exit = initVisualExit(visualEl, { reduced: reduced() });
ScrollTrigger.refresh();
motionQuery.addEventListener('change', () => exit?.setReducedMotion(reduced()));
if (import.meta.env?.DEV) window.__ct = { visual, creative, ScrollTrigger }; // testing only

// ---- Dev-only test helpers (jump to a progress; inspect from any angle) ----
if (import.meta.env?.DEV && creative) {
  const d = creative._debug;
  const cam0 = JSON.parse(JSON.stringify(d.cfg.camera));
  const trig = () => ScrollTrigger.getAll().find((t) => t.trigger?.id === 'creative-technology' && t.animation);
  Object.assign(window, {
    async goC(p, wait = 2500) {
      const t = trig();
      scrollTo(0, t.start + p * (t.end - t.start));
      await new Promise((r) => setTimeout(r, wait));
      ScrollTrigger.update();
      ScrollTrigger.getAll().forEach((s) => { if (s.animation) { s.getTween?.()?.progress(1); s.animation.progress(s.progress); } });
      d.render();
      return { p: +t.progress.toFixed(3), y: scrollY };
    },
    viewC(target, half, el, az) { Object.assign(d.cfg.camera, { target, halfH: half, halfW: half, elevation: el, azimuth: az }); d.render(); },
    resetC() { Object.assign(d.cfg.camera, JSON.parse(JSON.stringify(cam0))); d.render(); },
    gripPoint() { const g = d.stylusFromHand().grip; return [g.x, g.y, g.z]; },
  });
}
