import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createHandshake } from '../src/scenes/handshake/HandshakeScene.js';

gsap.registerPlugin(ScrollTrigger);

const params = new URLSearchParams(location.search);
const stage = document.getElementById('stage');
const canvas = document.getElementById('hands');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

if (webglAvailable()) {
  const hs = await createHandshake({ canvas, reducedMotion: reduced });
  window.__hs = hs; // for testing only

  const fit = () => {
    const r = stage.getBoundingClientRect();
    hs.resize(r.width, r.height);
  };
  new ResizeObserver(fit).observe(stage);
  fit();

  // Render only while the section is on screen.
  new IntersectionObserver(([e]) => hs.setVisible(e.isIntersecting)).observe(stage);

  if (params.has('p')) {
    hs.setProgress(+params.get('p')); // test hook: freeze at a progress value
    scrollTo(0, document.getElementById('track').offsetTop);
  } else if (reduced) {
    hs.setProgress(1); // final pose, no motion
  } else {
    ScrollTrigger.create({
      trigger: '#track',
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (st) => hs.setProgress(Math.min(1, st.progress / 0.85)),
    });
  }
  requestAnimationFrame(() => stage.classList.add('ready'));
}
