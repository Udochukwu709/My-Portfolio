import { createBlockField } from '../src/scenes/hero/BlockField.js';

const hero = document.getElementById('hero');
const canvas = document.getElementById('hero-canvas');
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
// Test hook: ?motion=reduce forces reduced motion regardless of the OS setting.
const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
const reduced = forceReduced || motionQuery.matches;
if (forceReduced) document.documentElement.classList.add('force-reduced-motion');
const coarse = matchMedia('(pointer: coarse)').matches;
const mobile = coarse || innerWidth < 768;

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

// No WebGL: the darkened poster image stays as the background.
if (webglAvailable()) {
  const field = createBlockField({ canvas, reducedMotion: reduced, mobile });
  window.__hero = field; // for testing only

  const fit = () => {
    const r = hero.getBoundingClientRect();
    field.resize(r.width, r.height);
  };
  new ResizeObserver(fit).observe(hero);
  fit();
  new IntersectionObserver(([e]) => field.setVisible(e.isIntersecting)).observe(hero);
  field.start();
  // Follow the OS setting if it changes while the page is open.
  motionQuery.addEventListener('change', (e) => field.setReducedMotion(forceReduced || e.matches));
  requestAnimationFrame(() => hero.classList.add('is-live'));

  // Pointer input on the whole hero (text is pointer-events: none).
  const toNdc = (e) => {
    const r = hero.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1];
  };
  hero.addEventListener('pointermove', (e) => {
    const [x, y] = toNdc(e);
    field.pointerMove(x, y, e.pointerType === 'touch' ? 'touch' : 'mouse');
  }, { passive: true });
  hero.addEventListener('pointerleave', () => field.pointerLeave(), { passive: true });
  // Touch: a gentle ripple where the finger lands; scrolling stays native.
  hero.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') field.pulse(...toNdc(e));
  }, { passive: true });
  hero.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') field.pointerLeave();
  }, { passive: true });
  hero.addEventListener('pointercancel', () => field.pointerLeave(), { passive: true });
}
