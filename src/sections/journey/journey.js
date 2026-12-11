// "The Journey So Far" — project showcase.
//
// The project rows are built from src/content/projects.js, so titles,
// descriptions and links are edited there, never here.
//
// Interaction (one project open at a time):
//   desktop  hover or keyboard focus opens a row: a grey band wipes across,
//            a thin lime rule draws, the title turns warm white, the
//            description is uncovered beside it; the other titles recede.
//            Moving to another row hands over directly; leaving collapses.
//            Clicking a title opens its live site in a new tab (only when the
//            config has a URL — never a placeholder link).
//   touch    the first tap opens a row (the description expands below the
//            title); tapping an open linked title visits the site. Tapping
//            elsewhere closes it.
//   keyboard Tab moves between titles (each opens as it's focused), Enter
//            visits, Escape closes.
//
// Scroll (scrubbed, reversible, no pinning): the globe draws itself out of
// the dark — lime paths settling into a silver grid — then the heading rises,
// the bracketed sentence is drawn and revealed, and the names follow in a
// stagger. Without WebGL the original globe artwork is shown, dimmed.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PROJECTS } from '../../content/projects.js';

gsap.registerPlugin(ScrollTrigger);

const STACKED = '(max-width: 1100px) and (orientation: portrait), (max-width: 539px)';
const RANGE = { start: 'top 88%', scrub: 0.8 };
const RANGE_STACKED = { start: 'top 92%', scrub: 0.8 };

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Scroll position where el's top reaches frac of the viewport, never past the page end. */
const topAt = (el, frac) => () => {
  const r = el.getBoundingClientRect();
  return Math.min(r.top + scrollY - innerHeight * frac, ScrollTrigger.maxScroll(window));
};

/** Words wrapped for layout; the sentence stays whole for assistive tech. */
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

const el = (tag, cls, attrs = {}) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

/** Build the rows from the project config. */
function renderProjects(list, projects) {
  list.textContent = '';
  return projects.map((p, i) => {
    const li = el('li', 'jr', { 'data-id': p.id });
    li.style.setProperty('--i', i);
    const descId = `jr-desc-${p.id}`;
    const linked = typeof p.url === 'string' && /^https?:\/\//.test(p.url);
    if (!linked && p.status === 'live' && import.meta.env?.DEV) {
      console.info(`[journey] "${p.title}" has no URL yet — set it in src/content/projects.js`);
    }

    const head = el('h3', 'jr__head');
    const mask = el('span', 'jr__mask');
    const name = linked
      ? el('a', 'jr__name', { href: p.url, target: '_blank', rel: 'noopener noreferrer', 'aria-describedby': descId })
      : el('button', 'jr__name', { type: 'button', 'aria-expanded': 'false', 'aria-controls': descId });
    const title = el('span', 'jr__title');
    title.textContent = p.title;
    name.append(title);
    if (linked) {
      const sr = el('span', 'vh');
      sr.textContent = ' (opens in a new tab)';
      name.append(sr);
    }
    mask.append(name);
    head.append(mask);

    const panel = el('div', 'jr__panel', { id: descId });
    const inner = el('div', 'jr__panel-inner');
    const desc = el('p', 'jr__desc');
    desc.textContent = p.description;
    inner.append(desc);
    if (linked || p.status === 'coming-soon') {
      const meta = el('p', 'jr__meta', { 'aria-hidden': linked ? 'true' : 'false' });
      meta.innerHTML = linked
        ? '<span class="jr__meta-fine">Visit site</span><span class="jr__meta-touch">Tap again to visit</span> <span class="jr__arrow">↗</span>'
        : 'Coming soon';
      inner.append(meta);
    }
    panel.append(inner);

    li.append(el('span', 'jr__band', { 'aria-hidden': 'true' }), el('span', 'jr__rule', { 'aria-hidden': 'true' }), head, panel);
    list.append(li);
    return { li, name, title, linked };
  });
}

export async function initJourney(section, { projects = PROJECTS } = {}) {
  const list = section.querySelector('.journey__list');
  const globeEl = section.querySelector('.journey__globe');
  const canvas = section.querySelector('.journey__canvas');
  const titleLines = [...section.querySelectorAll('.journey__title .jline > span')];
  const note = section.querySelector('.journey__note');
  const words = splitWords(section.querySelector('.journey__sentence'));
  const rows = renderProjects(list, projects);

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
  if (forceReduced) document.documentElement.classList.add('force-reduced-motion');
  let reduced = forceReduced || motionQuery.matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mobile = coarse || innerWidth < 768;

  // ---------------------------------------------------------------- rows
  let active = null;
  let lastPointer = 'mouse';
  let leaveTimer = 0;
  function setActive(row) {
    clearTimeout(leaveTimer);
    if (row === active) return;
    if (active) {
      active.li.classList.remove('is-active');
      if (!active.linked) active.name.setAttribute('aria-expanded', 'false');
    }
    active = row;
    if (row) {
      row.li.classList.add('is-active');
      if (!row.linked) row.name.setAttribute('aria-expanded', 'true');
    }
    list.classList.toggle('has-active', !!row);
  }
  const closeSoon = () => { clearTimeout(leaveTimer); leaveTimer = setTimeout(() => setActive(null), 90); };

  list.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; }, { passive: true });
  for (const row of rows) {
    row.li.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') setActive(row); });
    row.name.addEventListener('focus', () => setActive(row));
    row.name.addEventListener('click', (e) => {
      if (lastPointer === 'touch') {
        // tap-to-reveal: the first tap opens; a second tap on a link visits
        if (active !== row) { e.preventDefault(); setActive(row); return; }
        if (!row.linked) { setActive(null); return; }
      } else if (!row.linked) {
        setActive(row);
      }
      lastPointer = 'mouse';
    });
  }
  // Touch: the whole row (about 60px tall), not just the 29px title, opens
  // it. Taps on the title itself keep the tap-to-reveal / tap-to-visit logic.
  for (const row of rows) {
    row.li.addEventListener('click', (e) => {
      if (lastPointer !== 'touch' || row.name.contains(e.target) || e.target.closest('a')) return;
      setActive(active === row && !row.linked ? null : row);
      lastPointer = 'mouse';
    });
  }
  list.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') closeSoon(); });
  list.addEventListener('focusout', (e) => { if (!list.contains(e.relatedTarget)) closeSoon(); });
  list.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && active) setActive(null); // focus stays where it was
  });
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && active && !list.contains(e.target)) setActive(null);
  }, { passive: true });

  // ---------------------------------------------------------------- scroll
  let globe = null;
  const proxy = { p: 0 };
  const push = () => globe?.setProgress(proxy.p);
  const titles = rows.map((r) => r.title);
  let triggers = [];

  function build() {
    triggers.forEach((t) => { t.animation?.kill(); t.kill(); });
    triggers = [];
    gsap.set([...titleLines, ...words, ...titles, note, canvas], { clearProps: 'all' });
    section.classList.toggle('is-static', reduced);
    if (reduced) { proxy.p = 1; push(); return; }

    const stacked = matchMedia(STACKED).matches;
    const tl = gsap.timeline();
    tl.fromTo(proxy, { p: 0 }, { p: 1, duration: 1, ease: 'none', onUpdate: push, immediateRender: true }, 0);
    // heading: each line out of its mask
    tl.fromTo(titleLines, { yPercent: 108 }, { yPercent: 0, duration: 0.18, stagger: 0.07, ease: 'power3.out' }, 0.16);
    // the bracket draws (down, then across), the sentence follows line by line
    tl.fromTo(note, { '--ny': 0, '--nx': 0 }, { '--ny': 1, duration: 0.08, ease: 'power2.inOut' }, 0.3)
      .to(note, { '--nx': 1, duration: 0.12, ease: 'power2.out' }, 0.37);
    linesOf(words).forEach((row, i) => {
      tl.fromTo(row, { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.12, ease: 'power2.out' }, 0.36 + i * 0.05);
    });
    // project names, staggered
    tl.fromTo(titles, { yPercent: 110 }, { yPercent: 0, duration: 0.2, stagger: 0.09, ease: 'power3.out' }, 0.5);
    tl.set({}, {}, 1);
    triggers.push(ScrollTrigger.create({
      trigger: section,
      ...(stacked ? RANGE_STACKED : RANGE),
      end: topAt(section, stacked ? 0.05 : 0.12),
      animation: tl,
    }));

    // leaving: the globe drifts up and sinks back into the dark
    const exit = gsap.timeline();
    exit.fromTo(canvas, { yPercent: 0, opacity: 1 }, { yPercent: -8, opacity: 0.35, ease: 'power1.in', duration: 1 });
    triggers.push(ScrollTrigger.create({ trigger: section, start: 'bottom 70%', end: 'bottom 5%', scrub: 0.8, animation: exit }));
  }
  build();
  section.classList.add('is-ready');

  // ---------------------------------------------------------------- globe
  if (!canvas || !webglAvailable()) {
    section.classList.add('no-webgl');
    const img = section.querySelector('.journey__fallback');
    if (img?.dataset.src) img.src = img.dataset.src;
    return { setActive, rows, globe: null };
  }
  const { createGlobeScene } = await import('../../scenes/journey/GlobeScene.js');
  globe = createGlobeScene({ canvas, mobile, reducedMotion: reduced });
  const fit = () => {
    const s = globeEl.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    globe.resize(c.width, c.height, s.left - c.left, s.top - c.top, s.width, s.height);
  };
  new ResizeObserver(fit).observe(globeEl);
  fit();
  push();
  new IntersectionObserver(([e]) => globe.setVisible(e.isIntersecting), { rootMargin: '8% 0px' }).observe(canvas);
  requestAnimationFrame(() => section.classList.add('is-live'));

  // cursor parallax (mouse / pen only); the canvas never takes pointer events
  const opts = { passive: true };
  section.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = globeEl.getBoundingClientRect();
    globe.pointerMove((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -(e.clientY - (r.top + r.height / 2)) / (r.height / 2));
  }, opts);
  section.addEventListener('pointerleave', () => globe.pointerLeave(), opts);

  motionQuery.addEventListener('change', (e) => {
    reduced = forceReduced || e.matches;
    globe.setReducedMotion(reduced);
    build();
  });
  matchMedia(STACKED).addEventListener('change', () => { build(); ScrollTrigger.refresh(); });

  return { globe, setActive, rows, get progress() { return proxy.p; } };
}
