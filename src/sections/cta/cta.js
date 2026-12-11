// "Have an Idea? Let's bring it to life" — the closing call to action, and
// the footer below it. Styles are linked from the HTML page (never imported
// here).
//
// Entering (scrubbed, reversible, no pinning): the particle sculpture
// gathers out of the dark while "Have an idea?" and then "Let's bring it /
// to life" rise out of their masks, and LIFE fills with electric lime.
// The sculpture keeps living on its own (slow breathing, travelling creases)
// and the cursor disturbs its surface. Leaving into the footer: the
// sculpture recedes a little and dims, the heading settles upward, and the
// footer's contact lines rise into place.
// Reduced motion: everything is shown at once; the sculpture is still and
// ignores the cursor.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CONTACT, ctaDestination } from '../../content/contact.js';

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

// the call to action and the footer use only the configured contact details
function wireContact(section, footer, contact) {
  const link = section.querySelector('.cta__link');
  const dest = ctaDestination(contact);
  if (link && dest) {
    link.href = dest.href;
    if (dest.external) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    const sr = link.querySelector('.cta__dest');
    if (sr) sr.textContent = ` — ${dest.label}${dest.external ? ' (opens in a new tab)' : ''}`;
  } else if (link) {
    link.removeAttribute('href'); // no destination: plain text, never a dead link
  }

  const list = footer?.querySelector('.footer__list');
  if (!list) return;
  const items = [];
  if (contact.phone) {
    const a = document.createElement('a');
    a.href = `tel:${contact.phone.replace(/[^\d+]/g, '')}`;
    a.textContent = contact.phone;
    items.push(a);
  }
  if (contact.whatsapp && /^https:\/\//.test(contact.whatsapp)) {
    const a = document.createElement('a');
    a.href = contact.whatsapp;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'WhatsApp';
    const sr = document.createElement('span');
    sr.className = 'vh';
    sr.textContent = ' (opens in a new tab)';
    a.append(sr);
    items.push(a);
  } else {
    const s = document.createElement('span');
    s.textContent = 'WhatsApp';
    items.push(s);
  }
  if (contact.instagram?.handle && /^https:\/\/(www\.)?instagram\.com\//.test(contact.instagram.url)) {
    items.push(instagramLink(contact.instagram));
  }
  list.replaceChildren(...items.map((el) => {
    const li = document.createElement('li');
    const mask = document.createElement('span');
    mask.className = 'footer__mask';
    el.classList.add('footer__item');
    mask.append(el);
    li.append(mask);
    return li;
  }));
}

const SVG_NS = 'http://www.w3.org/2000/svg';
// Outline Instagram glyph: drawn in currentColor so it follows the footer's
// text colour; decorative, since the link text names the account.
function instagramIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'footer__icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const shapes = [
    ['rect', { x: 3, y: 3, width: 18, height: 18, rx: 5.2 }],
    ['circle', { cx: 12, cy: 12, r: 4.1 }],
    ['circle', { cx: 17.35, cy: 6.65, r: 1.15, fill: 'currentColor', stroke: 'none' }],
  ];
  for (const [tag, attrs] of shapes) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
  }
  return svg;
}
function instagramLink({ handle, url }) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.classList.add('footer__social');
  const text = document.createElement('span');
  text.className = 'footer__social-text';
  text.textContent = `@${handle}`;
  const sr = document.createElement('span');
  sr.className = 'vh';
  sr.textContent = ' on Instagram (opens in a new tab)';
  a.append(instagramIcon(), text, sr);
  return a;
}

export async function initCta(section, { footer = document.querySelector('.footer'), contact = CONTACT } = {}) {
  const stage = section.querySelector('.cta__stage');
  const canvas = section.querySelector('.cta__canvas');
  const title = section.querySelector('.cta__title');
  const lines = [...section.querySelectorAll('.cta__line > span')];
  const key = section.querySelector('.cta__key');
  wireContact(section, footer, contact);
  // The CTA is sized to share the last screen with the footer (see cta.css).
  if (footer) {
    const setFooterH = () => section.style.setProperty('--footer-h', `${footer.offsetHeight}px`);
    setFooterH();
    new ResizeObserver(setFooterH).observe(footer);
  }
  const footerBits = footer ? [...footer.querySelectorAll('.footer__item')] : [];

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
  if (forceReduced) document.documentElement.classList.add('force-reduced-motion');
  let reduced = forceReduced || motionQuery.matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mobile = coarse || innerWidth < 768;

  let sculpture = null;
  const state = { reveal: 0, recede: 0 };
  const push = () => sculpture?.setProgress(state);
  let triggers = [];

  function build() {
    triggers.forEach((t) => { t.animation?.kill(); t.kill(); });
    triggers = [];
    gsap.set([...lines, key, title, stage, ...footerBits], { clearProps: 'transform,opacity,backgroundPosition' });
    section.classList.toggle('is-static', reduced);
    footer?.classList.toggle('is-static', reduced);
    if (reduced) { state.reveal = 1; state.recede = 0; push(); return; }

    const stacked = matchMedia(STACKED).matches;
    // entering
    const tl = gsap.timeline();
    tl.fromTo(state, { reveal: 0 }, { reveal: 1, duration: 0.8, ease: 'power1.out', onUpdate: push, immediateRender: true }, 0);
    tl.fromTo(lines, { yPercent: 110 }, { yPercent: 0, duration: 0.26, stagger: 0.1, ease: 'power3.out', immediateRender: true }, stacked ? 0.38 : 0.3);
    tl.fromTo(key, { backgroundPosition: '100% 0%' }, { backgroundPosition: '0% 0%', duration: 0.2, ease: 'power2.inOut', immediateRender: true }, stacked ? 0.72 : 0.66);
    tl.set({}, {}, 1);
    triggers.push(ScrollTrigger.create({
      trigger: section,
      start: stacked ? 'top 92%' : 'top 85%',
      // complete exactly when the footer starts to enter, so the entrance
      // and the recede into the footer never overlap
      end: 'bottom bottom',
      scrub: 0.8,
      animation: tl,
    }));

    // leaving into the footer: recede, settle, the footer's lines rise in
    if (footer) {
      const out = gsap.timeline();
      out.fromTo(state, { recede: 0 }, { recede: 1, duration: 1, ease: 'none', onUpdate: push, immediateRender: false }, 0);
      out.fromTo(title, { yPercent: 0 }, { yPercent: -6, duration: 1, ease: 'none', immediateRender: false }, 0);
      out.fromTo(footerBits, { yPercent: 110 }, { yPercent: 0, duration: 0.5, stagger: 0.12, ease: 'power3.out', immediateRender: true }, 0.25);
      triggers.push(ScrollTrigger.create({ trigger: footer, start: 'top bottom', end: 'bottom bottom', scrub: 0.6, animation: out }));
    }
  }
  build();
  section.classList.add('is-ready');

  motionQuery.addEventListener('change', (e) => {
    reduced = forceReduced || e.matches;
    sculpture?.setReducedMotion(reduced);
    build();
    ScrollTrigger.refresh();
  });
  matchMedia(STACKED).addEventListener('change', () => { build(); ScrollTrigger.refresh(); });

  // ---------------------------------------------------------------- sculpture
  if (!canvas || !webglAvailable()) {
    section.classList.add('no-webgl');
    const img = section.querySelector('.cta__fallback');
    if (img?.dataset.src) img.src = img.dataset.src;
    return { sculpture: null, state };
  }
  const { createSculptureScene } = await import('../../scenes/cta/SculptureScene.js');
  sculpture = createSculptureScene({ canvas, mobile, reducedMotion: reduced });
  const fit = () => {
    const r = canvas.getBoundingClientRect();
    sculpture.resize(r.width, r.height);
  };
  new ResizeObserver(fit).observe(stage);
  fit();
  push();
  new IntersectionObserver(([e]) => sculpture.setVisible(e.isIntersecting), { rootMargin: '6% 0px' }).observe(canvas);
  requestAnimationFrame(() => section.classList.add('is-live'));

  // the pointer anywhere over the section disturbs the sculpture (mouse/pen;
  // a touch drag over the sculpture does too, without blocking scrolling)
  const opts = { passive: true };
  const move = (e) => {
    const r = canvas.getBoundingClientRect();
    sculpture.pointerMove(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
  };
  section.addEventListener('pointermove', move, opts);
  section.addEventListener('pointerleave', () => sculpture.pointerLeave(), opts);
  section.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') sculpture.pointerLeave(); }, opts);
  section.addEventListener('pointercancel', () => sculpture.pointerLeave(), opts);

  return { sculpture, state, get progress() { return state.reveal; } };
}
