// Design Philosophy — a cinematic pause between the projects and the call
// to action. Styles are linked from the HTML page (never imported here).
//
// The section is taller than the screen and its stage is sticky, so the
// statement holds in the middle of the screen for a short stretch (CSS
// sticky, no pinning or scroll hijacking). One scrubbed timeline covers the
// section's whole pass (top enters → bottom leaves):
//   entering  the dark folds rise out of the darkness; the statement comes up
//             line by line out of its masks, word after word; SEE,
//             UNDERSTAND, FEEL and EXPERIENCE fill with electric lime as
//             they land
//   holding   the full statement rests; the cloth drifts only as you scroll
//   leaving   the lines lift away out of their masks, the cloth flattens and
//             sinks, and a faint lime catches its crests
// Everything reverses when scrolling back. Reduced motion: the statement and
// a still surface are shown at once.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const STACKED = '(max-width: 1100px) and (orientation: portrait), (max-width: 539px)';

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

// Wrap each word in a mask (outer) and a moving part (inner). The words stay
// in a visually hidden copy for screen readers; the split copy is hidden
// from them.
function splitStatement(el) {
  const text = el.textContent.replace(/\s+/g, ' ').trim();
  const words = [];
  const visual = document.createElement('span');
  visual.className = 'ph__words';
  visual.setAttribute('aria-hidden', 'true');
  for (const node of [...el.childNodes]) {
    const key = node.nodeType === 1 && node.classList.contains('ph__key');
    for (const w of node.textContent.split(/\s+/).filter(Boolean)) {
      const mask = document.createElement('span');
      mask.className = 'ph__w';
      const inner = document.createElement('span');
      inner.className = key ? 'ph__in ph__in--key' : 'ph__in';
      inner.textContent = w;
      mask.append(inner);
      if (words.length) visual.append(' ');
      visual.append(mask);
      words.push({ mask, inner, key });
    }
  }
  const sr = document.createElement('span');
  sr.className = 'vh';
  sr.textContent = text;
  el.replaceChildren(sr, visual);
  el.classList.add('is-split');
  return words;
}

// group words into the lines they actually wrapped onto
function linesOf(words) {
  const lines = [];
  let top = null;
  for (const w of words) {
    const t = w.mask.offsetTop;
    if (top === null || Math.abs(t - top) > 4) { lines.push([]); top = t; }
    lines[lines.length - 1].push(w);
  }
  return lines;
}

export async function initPhilosophy(section) {
  const stage = section.querySelector('.philosophy__stage');
  const canvas = section.querySelector('.philosophy__canvas');
  const statement = section.querySelector('.philosophy__statement');

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
  if (forceReduced) document.documentElement.classList.add('force-reduced-motion');
  let reduced = forceReduced || motionQuery.matches;

  await document.fonts?.ready; // lines are measured with the final font
  const words = splitStatement(statement);
  const inners = words.map((w) => w.inner);

  let surface = null;
  const proxy = { p: 0 };
  const push = () => surface?.setProgress(proxy.p);
  let trigger = null;
  let marks = { hold: 0.36, leave: 0.64 };

  function build() {
    trigger?.animation?.kill();
    trigger?.kill();
    trigger = null;
    gsap.set(inners, { clearProps: 'transform,backgroundPosition' });
    section.classList.toggle('is-static', reduced);

    // where the stage starts holding and starts leaving, as fractions of
    // the section's whole pass (top enters … bottom leaves)
    const H = section.offsetHeight;
    const V = innerHeight;
    marks = { hold: V / (H + V), leave: H / (H + V) };
    surface?.setMarks(marks);
    if (reduced) { proxy.p = marks.hold; push(); return; }

    const stacked = matchMedia(STACKED).matches;
    const lines = linesOf(words);
    const tl = gsap.timeline();
    tl.fromTo(proxy, { p: 0 }, { p: 1, duration: 1, ease: 'none', onUpdate: push, immediateRender: true }, 0);

    // entering: line by line, word after word, out of the masks
    const lineStep = stacked ? 0.03 : 0.05;
    const wordStep = stacked ? 0.008 : 0.012;
    const t0 = marks.hold - (stacked ? 0.16 : 0.13);
    lines.forEach((line, i) => {
      const at = t0 + i * lineStep;
      line.forEach((w, j) => {
        const t = at + j * wordStep;
        tl.fromTo(w.inner, { yPercent: 112 }, { yPercent: 0, duration: 0.1, ease: 'power3.out', immediateRender: true }, t);
        // the key words fill with lime from left to right as they land
        if (w.key) {
          tl.fromTo(w.inner, { backgroundPosition: '100% 0%' },
            { backgroundPosition: '0% 0%', duration: 0.07, ease: 'power2.inOut', immediateRender: true }, t + 0.06);
        }
      });
    });

    // leaving: the lines lift away, top line first
    const out = marks.leave - 0.01;
    lines.forEach((line, i) => {
      tl.fromTo(line.map((w) => w.inner), { yPercent: 0 },
        { yPercent: -112, duration: 0.09, stagger: 0.006, ease: 'power2.in', immediateRender: false }, out + i * 0.028);
    });
    tl.set({}, {}, 1);

    trigger = ScrollTrigger.create({ trigger: section, start: 'top bottom', end: 'bottom top', scrub: 0.6, animation: tl });
  }
  build();
  section.classList.add('is-ready');

  // rebuild when the wrapping can change (width) — not for mobile toolbar
  // height changes
  let lastW = innerWidth;
  let timer = 0;
  addEventListener('resize', () => {
    if (innerWidth === lastW) return;
    lastW = innerWidth;
    clearTimeout(timer);
    timer = setTimeout(() => { build(); ScrollTrigger.refresh(); }, 180);
  });

  motionQuery.addEventListener('change', (e) => {
    reduced = forceReduced || e.matches;
    surface?.setReducedMotion(reduced);
    build();
    ScrollTrigger.refresh();
  });

  // ---------------------------------------------------------------- surface
  if (!canvas || !webglAvailable()) {
    section.classList.add('no-webgl');
    return { surface: null, get progress() { return proxy.p; }, rebuild: build };
  }
  const { createSurfaceScene } = await import('../../scenes/philosophy/SurfaceScene.js');
  surface = createSurfaceScene({ canvas, reducedMotion: reduced });
  surface.setMarks(marks);
  const fit = () => {
    const r = stage.getBoundingClientRect();
    surface.setCompact(matchMedia(STACKED).matches);
    surface.resize(r.width, r.height);
  };
  new ResizeObserver(fit).observe(stage);
  fit();
  push();
  new IntersectionObserver(([e]) => surface.setVisible(e.isIntersecting), { rootMargin: '10% 0px' }).observe(section);
  requestAnimationFrame(() => section.classList.add('is-live'));

  return { surface, get progress() { return proxy.p; }, get marks() { return marks; }, rebuild: build };
}
