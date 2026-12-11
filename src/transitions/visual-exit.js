// Visual & Motion Design → Creative Technology.
// As the handshake section scrolls away, its wireframe recedes into the dark
// (canvas fades, drifts back and up). The Creative Technology scene then
// sends fine lines down from there, turning lime as they reach the devices.
// Works from outside the approved section: it only styles the canvas element.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function initVisualExit(visualSection, { reduced = false } = {}) {
  const canvas = visualSection?.querySelector('.visual__canvas');
  if (!canvas) return null;
  let tl = null;
  function build(r) {
    tl?.scrollTrigger?.kill();
    tl?.kill();
    gsap.set(canvas, { clearProps: 'transform,filter' });
    if (r) return;
    tl = gsap.timeline({
      scrollTrigger: { trigger: visualSection, start: 'bottom 75%', end: 'bottom 15%', scrub: 0.8 },
    });
    tl.fromTo(canvas, { scale: 1, yPercent: 0, filter: 'brightness(1)' },
      { scale: 0.94, yPercent: -6, filter: 'brightness(0.25)', ease: 'power1.in', duration: 1 });
  }
  build(reduced);
  return { setReducedMotion: build };
}
