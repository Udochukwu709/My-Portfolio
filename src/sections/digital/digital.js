// "What I Do — Digital Experience" section.
// Text reveals with scroll (scrubbed, short range); the 3D devices play a
// one-time entrance when the section arrives, then only move in response to
// the cursor (returning to rest) and a slight scroll tilt.
// Without WebGL the original artwork is shown instead of the 3D scene.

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

/** Fonts are drawn into the device screens, so wait for them first. */
function fontsReady() {
  if (!document.fonts?.load) return Promise.resolve();
  const want = ['400 40px "Space Grotesk"', '500 40px "Space Grotesk"', '700 40px "Space Grotesk"'];
  return Promise.race([
    Promise.all(want.map((f) => document.fonts.load(f))),
    new Promise((r) => setTimeout(r, 2500)), // never block the scene on a slow font
  ]);
}

// Scroll range of the linked transition: from the section top entering the
// lower part of the viewport until it nears the top. Not pinned.
const FLOW_RANGE = { start: 'top 85%', end: 'top 15%', scrub: 0.8 };
// Stacked (phone) layout: the stage sits below the text, so the 3D part
// follows the stage itself and the text follows the section.
const STACKED = '(max-width: 1100px) and (orientation: portrait), (max-width: 539px)'; // same as Visual & Creative
const FLOW_STAGE_STACKED = { start: 'top 105%', end: 'top 30%', scrub: 0.8 };
const FLOW_TEXT_STACKED = { start: 'top 80%', end: 'top 30%', scrub: 0.8 };

/**
 * @param {HTMLElement} section  the .digital section
 * @param {{scrollLinked?: boolean}} [options]
 *   scrollLinked: the entrance follows scroll progress (Hero → Intro →
 *   Digital Experience flow) instead of playing once on arrival.
 */
export async function initDigital(section, { scrollLinked = false } = {}) {
  const stageEl = section.querySelector('.digital__stage');
  const canvas = section.querySelector('.digital__canvas');
  const lines = section.querySelectorAll('.digital__text .line > span');

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
  if (forceReduced) document.documentElement.classList.add('force-reduced-motion');
  let reduced = forceReduced || motionQuery.matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mobile = coarse || innerWidth < 768;

  if (scrollLinked) section.classList.add('digital--flow');
  const [label, title1, title2, desc] = lines;

  // ---- text ----
  let textTl = null;
  function buildText() {
    textTl?.scrollTrigger?.kill();
    textTl?.kill();
    textTl = null;
    gsap.set(lines, { clearProps: 'all' });
    if (reduced) return;
    if (scrollLinked) {
      // Same scroll range as the 3D entrance; the text finishes last, each
      // part at a slightly different moment.
      const range = matchMedia(STACKED).matches ? FLOW_TEXT_STACKED : FLOW_RANGE;
      textTl = gsap.timeline({ defaults: { ease: 'power2.out' }, scrollTrigger: { trigger: section, ...range } });
      textTl.fromTo(label, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.14 }, 0.5);
      textTl.fromTo([title1, title2], { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.18, stagger: 0.06 }, 0.58);
      textTl.fromTo(desc, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.16 }, 0.76);
      textTl.set({}, {}, 1);
      return;
    }
    textTl = gsap.timeline({
      scrollTrigger: { trigger: section, start: 'top 70%', once: true },
    });
    textTl.fromTo(lines, { yPercent: 110, opacity: 0 }, {
      yPercent: 0, opacity: 1, ease: 'expo.out', stagger: 0.08, duration: 0.8,
    });
  }
  buildText();
  section.classList.add('is-ready');

  // ---- 3D scene ----
  if (!canvas || !webglAvailable()) {
    section.classList.add('no-webgl');
    const img = section.querySelector('.digital__fallback');
    if (img?.dataset.src) img.src = img.dataset.src;
    return null;
  }

  await fontsReady();
  const { createDeviceScene } = await import('../../scenes/digital/DeviceScene.js');
  const scene = createDeviceScene({ canvas, mobile, reducedMotion: reduced });

  const fit = () => {
    const s = stageEl.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    scene.resize(c.width, c.height, s.left - c.left, s.top - c.top, s.width, s.height);
  };
  new ResizeObserver(fit).observe(stageEl);
  fit();
  // Draw only while the canvas (including its bleed) is near the viewport.
  new IntersectionObserver(([e]) => scene.setVisible(e.isIntersecting), { rootMargin: '10% 0px' }).observe(canvas);
  requestAnimationFrame(() => section.classList.add('is-live'));

  let entranceTrigger = null;
  function buildEntrance() {
    entranceTrigger?.animation?.kill();
    entranceTrigger?.kill();
    entranceTrigger = null;
    if (reduced) return;
    if (scrollLinked) {
      // Lines → laptop → phone → cards, scrubbed to scroll (reversible).
      const stacked = matchMedia(STACKED).matches;
      entranceTrigger = ScrollTrigger.create({
        trigger: stacked ? stageEl : section,
        ...(stacked ? FLOW_STAGE_STACKED : FLOW_RANGE),
        animation: scene.scrollTimeline(),
      });
    } else {
      // Entrance: plays once when the stage is well into view.
      entranceTrigger = ScrollTrigger.create({
        trigger: stageEl, start: 'top 72%', once: true, onEnter: () => scene.playEntrance(),
      });
    }
  }
  buildEntrance();
  // Scroll tilt: progress of the section through the viewport.
  ScrollTrigger.create({
    trigger: section,
    start: 'top bottom',
    end: 'bottom top',
    onUpdate: (st) => scene.setScroll(st.progress),
  });

  // Cursor parallax (mouse/pen only; touch scrolls natively).
  const opts = { passive: true };
  section.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = stageEl.getBoundingClientRect();
    const nx = ((e.clientX - (r.left + r.width / 2)) / (r.width / 2));
    const ny = -((e.clientY - (r.top + r.height / 2)) / (r.height / 2));
    scene.pointerMove(nx, ny);
  }, opts);
  section.addEventListener('pointerleave', () => scene.pointerLeave(), opts);

  motionQuery.addEventListener('change', (e) => {
    reduced = forceReduced || e.matches;
    scene.setReducedMotion(reduced);
    buildText();
    if (scrollLinked) buildEntrance();
  });
  // Rotating a tablet switches between the side-by-side and stacked layouts.
  matchMedia(STACKED).addEventListener('change', () => {
    buildText();
    if (scrollLinked) buildEntrance();
    ScrollTrigger.refresh();
  });

  return scene;
}
