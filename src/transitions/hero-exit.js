// Hero → Introduction: as the visitor scrolls away from the Hero, the block
// wall recedes (BlockField.setExit), the headline leaves line by line through
// a mask and the canvas dims into the next section's background. All of it
// is scrubbed to scroll position, so it reverses on the way back up. The
// hero's cursor interaction is untouched.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * @param {HTMLElement} hero
 * @param {object|null} field  BlockField controller (null without WebGL)
 * @param {{reduced: boolean}} opts
 */
export function initHeroExit(hero, field, { reduced = false } = {}) {
  const lines = hero.querySelectorAll('.hero__line > span');
  const sub = hero.querySelector('.hero__sub');
  const bg = hero.querySelector('.hero__bg');
  let tl = null;

  function build(isReduced) {
    tl?.scrollTrigger?.kill();
    tl?.kill();
    tl = null;
    gsap.set([...lines, sub, bg], { clearProps: 'all' });
    field?.setExit(0);
    if (isReduced) return;

    tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: 'bottom top',
        scrub: 0.6,
        onUpdate: (st) => field?.setExit(st.progress),
      },
    });
    // Supporting line goes first, then the headline lines leave upward
    // through their masks, top line first.
    tl.to(sub, { opacity: 0, y: -16, duration: 0.25 }, 0);
    tl.to(lines, { yPercent: -112, duration: 0.42, stagger: 0.06, ease: 'power2.in' }, 0.04);
    // Canvas dims toward the intro's charcoal over the whole exit.
    tl.to(bg, { opacity: 0.25, duration: 1 }, 0);
  }
  build(reduced);
  return { setReducedMotion: build };
}
