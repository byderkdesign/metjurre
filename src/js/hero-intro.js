// -----------------------------------------
// HERO-INTRO
// Bij elke pageload en na elke paginaovergang: de woorden van de titel schuiven één
// voor één achter een masker omhoog, de rest van de hero volgt met een zachte fade.
// Vereist: GSAP + SplitText. hero-intro.css verbergt de elementen tot dit script start.
// Na een overgang start transitions.js de intro, zodra de nieuwe pagina in beeld komt.
// -----------------------------------------

const heroIntroScope = '.section__hero, .section__page-hero, .contact__intro';
const heroIntroBefore = '.hero__priming, .meta-row';
const heroIntroAfter =
  '.hero__text, .pain__text, .contact__lead, .hero__intro + .btn-icon-link, .page-hero__actions, .hero__usps, .contact__details';

function playHeroIntro(container = document) {
  const hero = container.querySelector(heroIntroScope);
  if (!hero || hero.dataset.heroIntro) return;

  const title = hero.querySelector('h1');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!title || calm || !window.gsap || !window.SplitText) {
    hero.dataset.heroIntro = 'done';
    return;
  }

  const before = hero.querySelectorAll(heroIntroBefore);
  const after = hero.querySelectorAll(heroIntroAfter);
  // De knop heeft zelf al een transform met transition: die krijgt alleen de fade
  const shift = (i, el) => (el.matches('.btn-icon-link') ? 0 : 16);

  // Eerst de CSS loslaten: GSAP leest hieronder de echte eindstand uit (en zet de
  // beginstand in hetzelfde frame, dus er flitst niets)
  hero.dataset.heroIntro = 'playing';

  const split = SplitText.create(title, { type: 'words', mask: 'words', wordsClass: 'hero-intro__word' });

  gsap
    .timeline({
      defaults: { ease: 'power3.out', duration: 0.9 },
      onComplete: () => {
        // Titel terug naar gewone tekst, zodat er niets achterblijft in de pagina
        split.revert();
        hero.dataset.heroIntro = 'done';
      },
    })
    .from(before, { opacity: 0, y: shift, clearProps: 'opacity,transform' }, 0)
    .from(split.words, { yPercent: 120, duration: 1.1, ease: 'power4.out', stagger: 0.07 }, 0.1)
    .from(after, { opacity: 0, y: shift, stagger: 0.1, clearProps: 'opacity,transform' }, 0.45);
}

// Eerste pageload: wachten op de lettertypes, maar nooit lang
Promise.race([document.fonts?.ready, new Promise((resolve) => setTimeout(resolve, 800))]).then(() =>
  playHeroIntro()
);

// Vangnet: is de intro tijdens de overgang niet gestart, dan alsnog erna
if (window.barba) barba.hooks.afterEnter((data) => playHeroIntro(data.next.container));
