// "What I Do — Creative Technology" section.
// One scrubbed scroll range (no pinning) drives the 3D scene — devices in,
// hands in, the stylus drawing the lime path while the other hand types —
// and reveals the text with it:
//   heading — each line rises out of its own mask as the devices arrive;
//   description — line by line as the hands start working.
// Scrolling back up reverses everything. Without WebGL the original artwork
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

const RANGE = { start: 'top 62%', scrub: 0.8 };
const STACKED = '(max-width: 1100px) and (orientation: portrait), (max-width: 539px)';
const STAGE_STACKED = { start: 'top 95%', scrub: 0.8 };
const TEXT_STACKED = { start: 'top 80%', end: 'top 25%', scrub: 0.8 };

/** Scroll position where el's bottom reaches frac of the viewport, never past the page end. */
const endAt = (el, frac) => () => {
  const r = el.getBoundingClientRect();
  return Math.min(r.bottom + scrollY - innerHeight * frac, ScrollTrigger.maxScroll(window));
};

/** Words wrapped for layout; the full sentence stays readable to assistive tech. */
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
/** Group word spans into visual lines (by their top offset). */
function linesOf(words) {
  const rows = [];
  let top = null;
  for (const w of words) {
    const t = w.offsetTop;
    if (top === null || Math.abs(t - top) > 2) { rows.push([]); top = t; }
    rows[rows.length - 1].push(w);
  }
  return rows;
}

export async function initCreative(section) {
  const stageEl = section.querySelector('.creative__stage');
  const canvas = section.querySelector('.creative__canvas');
  const titleLines = [...section.querySelectorAll('.creative__title .cline > span')];
  const words = splitWords(section.querySelector('.creative__desc'));

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
  if (forceReduced) document.documentElement.classList.add('force-reduced-motion');
  let reduced = forceReduced || motionQuery.matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mobile = coarse || innerWidth < 768;

  let scene = null;
  const proxy = { p: 0 };
  const push = () => scene?.setProgress(proxy.p);

  function addText(tl, at) {
    // Heading: each line rises out of its mask.
    tl.fromTo(titleLines, { yPercent: 105 }, { yPercent: 0, duration: 0.16, stagger: 0.06, ease: 'power3.out' }, at.title);
    // Description: line by line, a short rise and fade.
    linesOf(words).forEach((row, i) => {
      tl.fromTo(row, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.12, ease: 'power2.out' }, at.desc + i * 0.06);
    });
  }

  let triggers = [];
  function build() {
    triggers.forEach((t) => { t.animation?.kill(); t.kill(); });
    triggers = [];
    gsap.set([...titleLines, ...words], { clearProps: 'all' });
    if (reduced) { proxy.p = 1; push(); return; }
    const stacked = matchMedia(STACKED).matches;
    const scene3d = (tl) => tl.fromTo(proxy, { p: 0 }, { p: 1, duration: 1, ease: 'none', onUpdate: push, immediateRender: true }, 0);
    if (stacked) {
      const t1 = gsap.timeline(); scene3d(t1);
      triggers.push(ScrollTrigger.create({ trigger: stageEl, ...STAGE_STACKED, end: endAt(stageEl, 0.82), animation: t1 }));
      const t2 = gsap.timeline(); addText(t2, { title: 0, desc: 0.3 }); t2.set({}, {}, 1);
      triggers.push(ScrollTrigger.create({ trigger: section, ...TEXT_STACKED, animation: t2 }));
    } else {
      // Heading as the devices settle; description as the hands start work.
      const tl = gsap.timeline(); scene3d(tl); addText(tl, { title: 0.2, desc: 0.36 });
      triggers.push(ScrollTrigger.create({ trigger: section, ...RANGE, end: endAt(section, 0.94), animation: tl }));
    }
  }
  build();
  section.classList.add('is-ready');

  if (!canvas || !webglAvailable()) {
    section.classList.add('no-webgl');
    const img = section.querySelector('.creative__fallback');
    if (img?.dataset.src) img.src = img.dataset.src;
    return null;
  }

  const { createCreativeScene } = await import('../../scenes/creative/CreativeScene.js');
  scene = await createCreativeScene({ canvas, mobile, reducedMotion: reduced });

  const fit = () => {
    const s = stageEl.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    scene.setCompact(matchMedia(STACKED).matches);
    scene.resize(c.width, c.height, s.left - c.left, s.top - c.top, s.width, s.height);
  };
  new ResizeObserver(fit).observe(stageEl);
  fit();
  push();
  new IntersectionObserver(([e]) => scene.setVisible(e.isIntersecting), { rootMargin: '10% 0px' }).observe(canvas);
  requestAnimationFrame(() => section.classList.add('is-live'));

  // Cursor (mouse / pen only).
  const opts = { passive: true };
  section.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = stageEl.getBoundingClientRect();
    scene.pointerMove((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -(e.clientY - (r.top + r.height / 2)) / (r.height / 2));
  }, opts);
  section.addEventListener('pointerleave', () => scene.pointerLeave(), opts);

  motionQuery.addEventListener('change', (e) => {
    reduced = forceReduced || e.matches;
    scene.setReducedMotion(reduced);
    build();
  });
  matchMedia(STACKED).addEventListener('change', () => { build(); ScrollTrigger.refresh(); });
  return scene;
}
