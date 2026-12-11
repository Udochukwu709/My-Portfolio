// The Journey So Far → Design Philosophy.
// As the project list scrolls away the globe loses its prominence: its
// wireframe fades into the darkness (on top of the Journey's own drift) —
// a fade rather than a dimming, so its dark body never shows as a disc — and
// the dark folds of Design Philosophy then rise out of that darkness. Works
// from outside the approved section: it only styles the globe's container.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function initJourneyExit(journeySection, { reduced = false } = {}) {
  const globe = journeySection.querySelector('.journey__globe');
  if (!globe) return null;
  let tl = null;
  function build(r) {
    tl?.scrollTrigger?.kill();
    tl?.kill();
    gsap.set(globe, { clearProps: 'opacity' });
    if (r) return;
    tl = gsap.timeline({
      scrollTrigger: { trigger: journeySection, start: 'bottom 85%', end: 'bottom 10%', scrub: 0.8 },
    });
    tl.fromTo(globe, { opacity: 1 }, { opacity: 0.08, ease: 'power1.in', duration: 1 });
  }
  build(reduced);
  return { setReducedMotion: build };
}
