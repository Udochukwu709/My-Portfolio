// Lab: Creative Technology → The Journey So Far. Not on the main site until
// approved.
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initCreative } from '../src/sections/creative/creative.js';
import { initCreativeExit } from '../src/transitions/creative-exit.js';
import { initJourney } from '../src/sections/journey/journey.js';

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
const reduced = () => forceReduced || motionQuery.matches;

const creativeEl = document.getElementById('creative-technology');
const [creative, journey] = await Promise.all([
  initCreative(creativeEl),
  initJourney(document.getElementById('journey')),
]);
const exit = initCreativeExit(creativeEl, { reduced: reduced() });
ScrollTrigger.refresh();
motionQuery.addEventListener('change', () => exit?.setReducedMotion(reduced()));
if (import.meta.env?.DEV) window.__jr = { creative, journey, ScrollTrigger }; // testing only

// ---- Dev-only test helper: jump to a progress of the Journey entrance ----
if (import.meta.env?.DEV) {
  window.goJ = async (p, wait = 2000) => {
    const t = ScrollTrigger.getAll().find((s) => s.trigger?.id === 'journey' && s.animation && s.vars.start !== 'bottom 70%');
    scrollTo(0, t.start + p * (t.end - t.start));
    await new Promise((r) => setTimeout(r, wait));
    ScrollTrigger.update();
    ScrollTrigger.getAll().forEach((s) => { if (s.animation) { const tw = s.getTween?.(); if (tw?.progress) tw.progress(1); s.animation.progress(s.progress); } });
    return { p: +t.progress.toFixed(2), y: scrollY };
  };
}
