// Hero section: mounts the interactive block field behind the headline.
// Without WebGL the darkened artwork (.hero__poster) stays as the background.

import { createBlockField } from '../../scenes/hero/BlockField.js';

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * @param {HTMLElement} hero  the .hero element (must contain canvas.hero__canvas)
 * @returns the block field controller, or null when WebGL is unavailable
 */
export function initHero(hero) {
  const canvas = hero.querySelector('.hero__canvas');
  if (!canvas || !webglAvailable()) return null;

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  // Testing aid: ?motion=reduce forces reduced motion regardless of the OS.
  const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
  if (forceReduced) document.documentElement.classList.add('force-reduced-motion');
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 768;

  const field = createBlockField({ canvas, reducedMotion: forceReduced || motionQuery.matches, mobile });

  const fit = () => {
    const r = hero.getBoundingClientRect();
    field.resize(r.width, r.height);
  };
  new ResizeObserver(fit).observe(hero);
  fit();
  // Render only while the hero is on screen.
  new IntersectionObserver(([e]) => field.setVisible(e.isIntersecting)).observe(hero);
  field.start();
  motionQuery.addEventListener('change', (e) => field.setReducedMotion(forceReduced || e.matches));
  requestAnimationFrame(() => hero.classList.add('is-live'));

  // Pointer: mouse ripples and press; touch gets a gentle ripple per tap.
  // All listeners are passive, so scrolling stays native.
  const opts = { passive: true };
  const toNdc = (e) => {
    const r = hero.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1];
  };
  hero.addEventListener('pointermove', (e) => {
    field.pointerMove(...toNdc(e), e.pointerType === 'touch' ? 'touch' : 'mouse');
  }, opts);
  hero.addEventListener('pointerleave', () => field.pointerLeave(), opts);
  hero.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') field.pulse(...toNdc(e));
  }, opts);
  hero.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') field.pointerLeave();
  }, opts);
  hero.addEventListener('pointercancel', () => field.pointerLeave(), opts);

  return field;
}
