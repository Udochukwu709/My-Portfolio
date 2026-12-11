// Lab: Hero → A Little Introduction → Digital Experience, with the
// scroll-linked transitions. Not on the main site until approved.
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initHero } from '../src/sections/hero/hero.js';
import { initHeroExit } from '../src/transitions/hero-exit.js';
import { initIntro } from '../src/sections/intro/intro.js';
import { initDigital } from '../src/sections/digital/digital.js';

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
const reduced = () => forceReduced || motionQuery.matches;

const hero = document.getElementById('hero');
const field = initHero(hero);
const exit = initHeroExit(hero, field, { reduced: reduced() });
const intro = initIntro(document.getElementById('introduction'), { reduced: reduced() });
const scene = await initDigital(document.getElementById('digital-experience'), { scrollLinked: true });
ScrollTrigger.refresh();

motionQuery.addEventListener('change', () => {
  exit.setReducedMotion(reduced());
  intro.setReducedMotion(reduced());
});
if (import.meta.env?.DEV) window.__flow = { field, scene, ScrollTrigger }; // testing only
