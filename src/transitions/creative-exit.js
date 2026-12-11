// Creative Technology → The Journey So Far.
// As the devices scroll away they recede into the dark (canvas drifts up
// and dims); the globe below then draws itself in the same electric lime
// as the stylus path before settling into its silver grid — the paths
// reorganising into a sphere. Works from outside the approved section: it
// only styles the canvas element.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function initCreativeExit(creativeSection, { reduced = false } = {}) {
  const canvas = creativeSection?.querySelector('.creative__canvas');
  if (!canvas) return null;
  let tl = null;
  function build(r) {
    tl?.scrollTrigger?.kill();
    tl?.kill();
    gsap.set(canvas, { clearProps: 'transform,filter' });
    if (r) return;
    tl = gsap.timeline({
      scrollTrigger: { trigger: creativeSection, start: 'bottom 80%', end: 'bottom 15%', scrub: 0.8 },
    });
    // (no scale: the canvas bleeds off the right edge, and shrinking it
    // would expose that edge across the forearm)
    tl.fromTo(canvas, { yPercent: 0, filter: 'brightness(1)' },
      { yPercent: -6, filter: 'brightness(0.22)', ease: 'power1.in', duration: 1 });
  }
  build(reduced);
  return { setReducedMotion: build };
}
