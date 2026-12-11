// A Little Introduction: the paragraph lights up word by word as it scrolls
// into view (scrubbed, so it reverses on the way back up), and the fine grid
// behind it drifts slightly for depth. Reduced motion: everything is simply
// visible.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/** Wrap each word in a span, keeping highlighted phrases' colour. */
function splitWords(el) {
  const words = [];
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(part); continue; }
          const w = document.createElement('span');
          w.className = 'w';
          w.textContent = part;
          frag.append(w);
          words.push(w);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child);
      }
    }
  };
  walk(el);
  return words;
}

/**
 * @param {HTMLElement} section  the .intro section
 * @param {{reduced: boolean}} opts
 */
export function initIntro(section, { reduced = false } = {}) {
  const label = section.querySelector('.intro__label');
  const text = section.querySelector('.intro__text');
  const grid = section.querySelector('.intro__grid');
  // Screen readers get the sentence whole, not word by word.
  text.setAttribute('aria-label', text.textContent.replace(/\s+/g, ' ').trim());
  const words = splitWords(text);
  words.forEach((w) => w.setAttribute('aria-hidden', 'true'));

  const triggers = [];
  function build(isReduced) {
    triggers.splice(0).forEach((t) => { t.scrollTrigger?.kill(); t.kill(); });
    gsap.set([label, ...words, grid], { clearProps: 'all' });
    if (isReduced) return;

    // Label slides up as the section arrives.
    triggers.push(gsap.fromTo(label, { yPercent: 60, opacity: 0 }, {
      yPercent: 0, opacity: 1, ease: 'power2.out',
      scrollTrigger: { trigger: section, start: 'top 85%', end: 'top 55%', scrub: 0.5 },
    }));
    // Words: dim → full, in reading order, over a short scroll range.
    triggers.push(gsap.fromTo(words, { opacity: 0.14 }, {
      opacity: 1, ease: 'none', stagger: 0.05,
      scrollTrigger: { trigger: text, start: 'top 85%', end: 'bottom 62%', scrub: 0.5 },
    }));
    // Grid drifts a little slower than the page.
    triggers.push(gsap.fromTo(grid, { yPercent: -6 }, {
      yPercent: 6, ease: 'none',
      scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: true },
    }));
  }
  build(reduced);
  return { setReducedMotion: build };
}
