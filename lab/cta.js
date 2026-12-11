// Lab: Design Philosophy → Have an Idea? → footer (not integrated).
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initPhilosophy } from '../src/sections/philosophy/philosophy.js';
import { initCta } from '../src/sections/cta/cta.js';

const [philosophy, cta] = await Promise.all([
  initPhilosophy(document.getElementById('design-philosophy')),
  initCta(document.getElementById('have-an-idea')),
]);
ScrollTrigger.refresh();

if (import.meta.env?.DEV) {
  window.__cta = { philosophy, cta, ScrollTrigger }; // testing only
  // jump to a point of the CTA entrance (0…1), or past it into the footer (1…2)
  window.goC = async (p, wait = 1600) => {
    const all = ScrollTrigger.getAll();
    const t = all.find((s) => s.trigger?.id === 'have-an-idea');
    const f = all.find((s) => s.trigger?.classList?.contains('footer'));
    const y = p <= 1 ? t.start + p * (t.end - t.start) : f.start + (p - 1) * (f.end - f.start);
    scrollTo(0, y);
    await new Promise((r) => setTimeout(r, wait));
    ScrollTrigger.update();
    all.forEach((s) => { if (s.animation) { const tw = s.getTween?.(); if (tw?.progress) tw.progress(1); s.animation.progress(s.progress); } });
    return { y: scrollY, entry: +t.progress.toFixed(2), footer: +f.progress.toFixed(2) };
  };
}
