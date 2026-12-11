// "What I Do — Visual & Motion Design" section.
// One scrubbed scroll range (no pinning) drives the handshake from the dark
// to a settled grip, and reveals the text in step with it:
//   heading — each line uncovered through a clip, as the palms meet;
//   description — word by word, as the fingers wrap and the thumbs close.
// Scrolling back up reverses everything. The cursor also moves the hands:
// they lean toward it and the grip tightens when it is over the clasp. Without WebGL the original artwork
// is shown instead.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

// Desktop / tablet: from the section top entering the viewport until the
// section fills it. Phone / portrait tablet (stacked): the handshake follows
// its own stage.
const RANGE = { start: 'top 62%', end: 'bottom 92%', scrub: 0.8 };
const STACKED = '(max-width: 1100px) and (orientation: portrait), (max-width: 539px)';
const STAGE_STACKED = { start: 'top 100%', end: 'bottom 80%', scrub: 0.8 };
const TEXT_STACKED = { start: 'top 80%', end: 'top 25%', scrub: 0.8 };

/**
 * Scroll position where `el`'s bottom reaches `frac` of the viewport, but
 * never past the end of the page — so the sequence still completes while
 * this is the last section.
 */
const endAt = (el, frac) => () => {
  const r = el.getBoundingClientRect();
  return Math.min(r.bottom + scrollY - innerHeight * frac, ScrollTrigger.maxScroll(window));
};

/** Wrap each word of the description; the full sentence stays readable to assistive tech. */
function splitWords(p) {
  const text = p.textContent.trim().replace(/\s+/g, ' ');
  p.textContent = '';
  const sr = document.createElement('span');
  sr.className = 'vh';
  sr.textContent = text;
  const vis = document.createElement('span');
  vis.setAttribute('aria-hidden', 'true');
  text.split(' ').forEach((word, i, all) => {
    const w = document.createElement('span');
    w.className = 'w';
    w.textContent = i < all.length - 1 ? `${word} ` : word;
    vis.append(w);
  });
  p.append(sr, vis);
  return [...vis.children];
}

/**
 * @param {HTMLElement} section  the .visual section
 */
export async function initVisual(section) {
  const stageEl = section.querySelector('.visual__stage');
  const canvas = section.querySelector('.visual__canvas');
  const titleLines = [...section.querySelectorAll('.visual__title .vline > span')];
  const words = splitWords(section.querySelector('.visual__desc'));

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
  if (forceReduced) document.documentElement.classList.add('force-reduced-motion');
  let reduced = forceReduced || motionQuery.matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mobile = coarse || innerWidth < 768;

  let scene = null;
  const proxy = { p: 0 };
  const push = () => scene?.setProgress(proxy.p);

  // Text reveals, positioned on the same 0 → 1 scale as the handshake.
  function addText(tl, at = { title: 0.44, desc: 0.66 }) {
    // Heading: clipped from the right edge (the text is right-aligned),
    // with a small slide toward it.
    tl.fromTo(titleLines,
      { clipPath: 'inset(-10% 0% -10% 100%)', xPercent: 6 },
      { clipPath: 'inset(-10% 0% -10% 0%)', xPercent: 0, duration: 0.2, stagger: 0.07, ease: 'power3.out' },
      at.title);
    // Description: word by word, rising and brightening.
    tl.fromTo(words,
      { opacity: 0, yPercent: 60 },
      { opacity: 1, yPercent: 0, duration: 0.1, stagger: 0.016, ease: 'power2.out' },
      at.desc);
  }

  let triggers = [];
  function build() {
    triggers.forEach((t) => { t.animation?.kill(); t.kill(); });
    triggers = [];
    gsap.set([...titleLines, ...words], { clearProps: 'all' });
    if (reduced) {
      proxy.p = 1;
      push();
      return;
    }
    const stacked = matchMedia(STACKED).matches;
    const hand = (tl) => tl.fromTo(proxy, { p: 0 }, { p: 1, duration: 1, ease: 'none', onUpdate: push, immediateRender: true }, 0);
    if (stacked) {
      const handTl = gsap.timeline();
      hand(handTl);
      triggers.push(ScrollTrigger.create({ trigger: stageEl, ...STAGE_STACKED, end: endAt(stageEl, 0.8), animation: handTl }));
      // On a phone the text comes first, so it reveals on its own range.
      const textTl = gsap.timeline();
      addText(textTl, { title: 0, desc: 0.3 });
      textTl.set({}, {}, 1);
      triggers.push(ScrollTrigger.create({ trigger: section, ...TEXT_STACKED, animation: textTl }));
    } else {
      const tl = gsap.timeline();
      hand(tl);
      addText(tl);
      triggers.push(ScrollTrigger.create({ trigger: section, ...RANGE, end: endAt(section, 0.92), animation: tl }));
    }
  }
  build();
  section.classList.add('is-ready');

  // ---- 3D ----
  if (!canvas || !webglAvailable()) {
    section.classList.add('no-webgl');
    const img = section.querySelector('.visual__fallback');
    if (img?.dataset.src) img.src = img.dataset.src;
    return null;
  }

  const { createHandshakeScroll } = await import('../../scenes/visual/HandshakeScroll.js');
  scene = await createHandshakeScroll({ canvas, mobile, reducedMotion: reduced });

  const fit = () => {
    const s = stageEl.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    scene.resize(c.width, c.height, s.left - c.left, s.top - c.top, s.width, s.height);
  };
  new ResizeObserver(fit).observe(stageEl);
  fit();
  push();
  // Draw only while the canvas (including its bleed) is near the viewport.
  new IntersectionObserver(([e]) => scene.setVisible(e.isIntersecting), { rootMargin: '10% 0px' }).observe(canvas);
  requestAnimationFrame(() => section.classList.add('is-live'));

  // Cursor (mouse / pen only; touch scrolls natively).
  const opts = { passive: true };
  section.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const c = canvas.getBoundingClientRect();
    scene.pointerMove(e.clientX - c.left, e.clientY - c.top);
  }, opts);
  section.addEventListener('pointerleave', () => scene.pointerLeave(), opts);

  const onMotionChange = (e) => {
    reduced = forceReduced || e.matches;
    scene.setReducedMotion(reduced);
    build();
  };
  motionQuery.addEventListener('change', onMotionChange);
  // The layout switches between stacked and side by side.
  matchMedia(STACKED).addEventListener('change', () => { build(); ScrollTrigger.refresh(); });

  return scene;
}
