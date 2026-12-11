// Lab: Digital Experience → Visual & Motion Design. Not on the main site
// until approved.
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initDigital } from '../src/sections/digital/digital.js';
import { initVisual } from '../src/sections/visual/visual.js';

const [digital, visual] = await Promise.all([
  initDigital(document.getElementById('digital-experience'), { scrollLinked: true }),
  initVisual(document.getElementById('visual-motion')),
]);
ScrollTrigger.refresh();
if (import.meta.env?.DEV) window.__vm = { digital, visual, ScrollTrigger }; // testing only
