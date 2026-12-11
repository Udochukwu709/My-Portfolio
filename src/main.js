// Styles are linked from index.html, so the page is styled even if this
// script cannot run.
//
// Hero → A Little Introduction → Digital Experience → Visual & Motion Design
// → Creative Technology → The Journey So Far → Design Philosophy → Have an
// Idea? → footer.
// Text renders as plain
// HTML immediately; three.js and GSAP load as separate chunks. The sections
// are connected by scroll-linked transitions (reversible, never pinned):
// the hero wall recedes, the intro lights up word by word, and lines from the
// hero's geometry re-form as the Digital Experience devices, and fine lines
// fall from there onto the wireframe hands of the handshake; the handshake
// then recedes as fine lines lead into Creative Technology's lime paths,
// and those devices dim away as the lime lines draw the Journey globe; the
// globe then sinks into darkness as the dark folds of Design Philosophy rise;
// those folds sink with a hint of lime as the particle sculpture gathers.

const hero = document.getElementById('hero');
const intro = document.getElementById('introduction');
const digital = document.getElementById('digital-experience');
const visual = document.getElementById('visual-motion');
const creative = document.getElementById('creative-technology');
const journey = document.getElementById('journey');
const philosophy = document.getElementById('design-philosophy');
const cta = document.getElementById('have-an-idea');

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');

// Persistent Contact link: hides while the footer is visible, and travels
// there smoothly (instantly under reduced motion), then moves focus to it.
const contactLink = document.querySelector('.site-contact');
const footerEl = document.getElementById('contact');
if (contactLink && footerEl) {
  let overFooter = false;
  let tucked = false;
  const sync = () => contactLink.classList.toggle('is-hidden', overFooter || tucked);
  new IntersectionObserver(([e]) => { overFooter = e.isIntersecting; sync(); }, { threshold: 0.35 })
    .observe(footerEl);
  // The link has no background, so it would sit on top of headings as they
  // scroll past: it tucks away while scrolling down and comes back as soon as
  // the visitor scrolls up (or reaches the top). Keyboard focus always brings
  // it back.
  const compact = { matches: true };
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    const next = compact.matches && y > 120 && y > lastY + 2 ? true
      : (y < lastY - 2 || y <= 120 || !compact.matches) ? false : tucked;
    lastY = y;
    if (next !== tucked) { tucked = next; sync(); }
  }, { passive: true });
  contactLink.addEventListener('focus', () => { tucked = false; sync(); });
  contactLink.addEventListener('click', (e) => {
    e.preventDefault();
    const top = footerEl.getBoundingClientRect().top + scrollY;
    scrollTo({ top, behavior: reduced() ? 'auto' : 'smooth' });
    footerEl.focus({ preventScroll: true });
    history.replaceState(null, '', '#contact');
  });
}
// Testing aid: ?motion=reduce forces reduced motion regardless of the OS.
const forceReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
const reduced = () => forceReduced || motionQuery.matches;

Promise.all([
  import('./sections/hero/hero.js'),
  import('./transitions/hero-exit.js'),
  import('./sections/intro/intro.js'),
  import('./sections/digital/digital.js'),
  import('./sections/visual/visual.js'),
  import('./transitions/visual-exit.js'),
  import('./sections/creative/creative.js'),
  import('./transitions/creative-exit.js'),
  import('./sections/journey/journey.js'),
  import('./transitions/journey-exit.js'),
  import('./sections/philosophy/philosophy.js'),
  import('./sections/cta/cta.js'),
  import('gsap/ScrollTrigger'),
]).then(async ([{ initHero }, { initHeroExit }, { initIntro }, { initDigital }, { initVisual }, { initVisualExit }, { initCreative }, { initCreativeExit }, { initJourney }, { initJourneyExit }, { initPhilosophy }, { initCta }, { ScrollTrigger }]) => {
  const field = hero ? initHero(hero) : null;
  const exit = hero ? initHeroExit(hero, field, { reduced: reduced() }) : null;
  const introCtl = intro ? initIntro(intro, { reduced: reduced() }) : null;
  const [scene, hands, tools, projects, statement, closing] = await Promise.all([
    digital ? initDigital(digital, { scrollLinked: true }) : null,
    visual ? initVisual(visual) : null,
    creative ? initCreative(creative) : null,
    journey ? initJourney(journey) : null,
    philosophy ? initPhilosophy(philosophy) : null,
    cta ? initCta(cta) : null,
  ]);
  const visualExit = visual && creative ? initVisualExit(visual, { reduced: reduced() }) : null;
  const creativeExit = creative && journey ? initCreativeExit(creative, { reduced: reduced() }) : null;
  const journeyExit = journey && philosophy ? initJourneyExit(journey, { reduced: reduced() }) : null;
  ScrollTrigger.refresh(); // layout is final once the 3D scenes have mounted

  motionQuery.addEventListener('change', () => {
    exit?.setReducedMotion(reduced());
    introCtl?.setReducedMotion(reduced());
    visualExit?.setReducedMotion(reduced());
    creativeExit?.setReducedMotion(reduced());
    journeyExit?.setReducedMotion(reduced());
  });
  if (import.meta.env.DEV) Object.assign(window, { __hero: field, __digital: scene, __visual: hands, __creative: tools, __journey: projects, __philosophy: statement, __cta: closing, __flow: { field, scene, hands, tools, projects, statement, closing, ScrollTrigger } });
});
