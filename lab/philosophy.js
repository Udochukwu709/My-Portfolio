// Lab: The Journey So Far → Design Philosophy (not integrated).
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initJourney } from '../src/sections/journey/journey.js';
import { initJourneyExit } from '../src/transitions/journey-exit.js';
import { initPhilosophy } from '../src/sections/philosophy/philosophy.js';

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
const reduced = () => forceReduced || motionQuery.matches;

const journeyEl = document.getElementById('journey');
const [journey, philosophy] = await Promise.all([
  initJourney(journeyEl),
  initPhilosophy(document.getElementById('design-philosophy')),
]);
const exit = initJourneyExit(journeyEl, { reduced: reduced() });
ScrollTrigger.refresh();
motionQuery.addEventListener('change', () => exit?.setReducedMotion(reduced()));

if (import.meta.env?.DEV) {
  window.__ph = { journey, philosophy, ScrollTrigger }; // testing only
  // jump to a point of the Design Philosophy pass (0 = top enters, 1 = bottom leaves)
  window.goP = async (p, wait = 1600) => {
    const t = ScrollTrigger.getAll().find((s) => s.trigger?.id === 'design-philosophy');
    scrollTo(0, t.start + p * (t.end - t.start));
    await new Promise((r) => setTimeout(r, wait));
    ScrollTrigger.update();
    ScrollTrigger.getAll().forEach((s) => { if (s.animation) { const tw = s.getTween?.(); if (tw?.progress) tw.progress(1); s.animation.progress(s.progress); } });
    return { p: +t.progress.toFixed(3), y: scrollY };
  };
}
