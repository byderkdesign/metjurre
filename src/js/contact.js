// -----------------------------------------
// CONTACT: formulier in stappen
// De stappen, vragen en keuzes staan in Webflow (data-form-step, data-form-for).
// - Eén stap tegelijk in beeld, met GSAP; antwoorden blijven staan bij teruggaan
// - Stap 2 toont de keuzes die bij het antwoord van stap 1 horen (data-form-for)
// - Kwam iemand van een dienstpagina (of via ?onderwerp=), dan staat er een keuze klaar
// - Webflow-formulier en Turnstile opnieuw koppelen na een Barba-overgang
// -----------------------------------------

// Herkomst: naam voor Jurre in de mail, en (als dat duidelijk is) de keuze in stap 1
const contactSources = {
  coaching: { label: 'Coaching', who: 'Mezelf' },
  leiderschapscoaching: { label: 'Leiderschapscoaching', who: 'Mezelf' },
  trainingen: { label: 'Trainingen', who: 'Mijn team' },
  'disc-analyse': { label: 'DISC-analyse' },
};

const contactErrors = {
  wie: 'Kies er eentje, dan weet ik waar we beginnen.',
  vraag: 'Kies wat het dichtst in de buurt komt. Weet je het nog niet, dan mag dat ook.',
  naam: 'Ik mis je naam nog, dan weet ik wie ik mag antwoorden.',
  bereik: 'Ik mis je e-mailadres of telefoonnummer nog, anders kan ik je niet antwoorden.',
  email: 'Je e-mailadres lijkt nog niet te kloppen. Kijk je het even na?',
};

const contactReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function contactSource(previousPath) {
  const wanted = new URLSearchParams(location.search).get('onderwerp');
  const key = (wanted || (previousPath || '').split('/').filter(Boolean).pop() || '').toLowerCase();
  return contactSources[key] || null;
}

function previousPathFromReferrer() {
  try {
    const url = new URL(document.referrer);
    return url.origin === location.origin ? url.pathname : '';
  } catch (e) {
    return '';
  }
}

function initContact(scope = document, { previousPath = '', introDelay = 0 } = {}) {
  scope.querySelectorAll('[data-contact-form]').forEach((card) => {
    const form = card.querySelector('form');
    const root = card.querySelector('[data-form-steps]');
    if (!form || !root || card.dataset.contactReady) return;
    card.dataset.contactReady = 'true';

    const stage = root.querySelector('[data-form-stage]');
    const steps = [...root.querySelectorAll('[data-form-step]')];
    const count = root.querySelector('[data-form-count]');
    const bar = root.querySelector('[data-form-bar]');
    const hint = root.querySelector('[data-form-hint]');
    const back = form.querySelector('[data-form-back]');
    const next = form.querySelector('[data-form-next]');
    const send = form.querySelector('[data-form-submit]');
    const privacy = form.querySelector('.contact__privacy');
    const submit = form.querySelector('[type="submit"]');
    const field = (id) => form.querySelector(`#${id}`);
    const checked = (step) => step.querySelector('input[type="radio"]:checked');
    const stepByKey = (key) => steps.find((s) => s.dataset.formStep === key);
    const canAnimate = () => !!window.gsap && !contactReduced();

    let index = 0;
    let timeline = null;
    let sending = false;
    let changedAt = -1000;

    // Eigen meldingen in plaats van de standaardballonnen van de browser
    form.noValidate = true;

    // Deze twee zijn via de Webflow-API niet te zetten: de hint in een veld staat er
    // als data-placeholder, en een knop zonder type zou het formulier versturen
    form.querySelectorAll('[data-placeholder]').forEach((el) => (el.placeholder = el.dataset.placeholder));
    if (back) back.type = 'button';

    steps.forEach((step, i) => {
      const title = step.querySelector('.form-step__title');
      title.id = title.id || `stap-${i + 1}`;
      title.tabIndex = -1;
      step.setAttribute('role', 'group');
      step.setAttribute('aria-labelledby', title.id);
      const error = step.querySelector('[data-form-error]');
      error.id = `stap-${i + 1}-fout`;
      error.setAttribute('role', 'alert');
      error.textContent = '';
    });
    if (hint) hint.textContent = '';

    // ---------- Keuzes van stap 2 volgen stap 1 ----------
    function syncQuestions() {
      const who = checked(stepByKey('wie'))?.value;
      root.querySelectorAll('[data-form-for]').forEach((group) => {
        const active = group.dataset.formFor === who;
        group.classList.toggle('is-active', active);
        if (!active) group.querySelectorAll('input:checked').forEach((input) => (input.checked = false));
      });
    }

    // ---------- Foutmeldingen ----------
    function clearError(step) {
      step.querySelector('[data-form-error]').textContent = '';
      step.querySelectorAll('[aria-invalid]').forEach((el) => {
        el.removeAttribute('aria-invalid');
        el.removeAttribute('aria-describedby');
      });
    }

    function showError(step, message, fields) {
      clearError(step);
      const error = step.querySelector('[data-form-error]');
      error.textContent = message;
      fields.forEach((el) => {
        el.setAttribute('aria-invalid', 'true');
        el.setAttribute('aria-describedby', error.id);
      });
      fields[0]?.focus();
      if (canAnimate()) gsap.fromTo(error, { autoAlpha: 0, y: -6 }, { autoAlpha: 1, y: 0, duration: 0.4, clearProps: 'all' });
      return false;
    }

    function validate(step) {
      const key = step.dataset.formStep;
      if (key === 'wie' || key === 'vraag') {
        if (checked(step)) return true;
        const group = step.querySelector('.form-step__options.is-active') || step;
        return showError(step, contactErrors[key], [...group.querySelectorAll('input')]);
      }
      if (key === 'contact') {
        const name = field('naam');
        const email = field('emailadres');
        const phone = field('telefoon');
        if (!name.value.trim()) return showError(step, contactErrors.naam, [name]);
        if (!email.value.trim() && !phone.value.trim()) return showError(step, contactErrors.bereik, [email, phone]);
        if (email.value.trim() && !/^\S+@\S+\.\S+$/.test(email.value.trim())) return showError(step, contactErrors.email, [email]);
      }
      return true;
    }

    // ---------- Stappen tonen ----------
    const progress = () => (index + 1) / steps.length;

    function showStep() {
      const last = index === steps.length - 1;
      steps.forEach((step, i) => step.classList.toggle('is-active', i === index));
      count.textContent = `Stap ${index + 1} van ${steps.length}`;
      back?.classList.toggle('is-hidden', index === 0);
      next?.classList.toggle('is-hidden', last);
      send?.classList.toggle('is-hidden', !last);
      privacy?.classList.toggle('is-hidden', !last);
    }

    // Wat er in een stap na elkaar binnenkomt
    const itemsOf = (step) =>
      [...step.querySelectorAll('.form-step__text, .form-step__hint, .choice, .contact__field')].filter(
        (el) => el.offsetParent !== null && !el.parentElement.closest('.contact__field')
      );

    // Titel komt woord voor woord achter een masker omhoog, daarna volgen de keuzes
    function stepIn(step, direction = 1) {
      const tl = gsap.timeline();
      const title = step.querySelector('.form-step__title');
      if (window.SplitText) {
        gsap.registerPlugin(SplitText);
        const split = SplitText.create(title, { type: 'words', mask: 'words', wordsClass: 'form-word' });
        tl.from(split.words, { yPercent: 110, duration: 0.7, stagger: 0.04, onComplete: () => split.revert() }, 0);
        tl.eventCallback('onInterrupt', () => split.revert());
      } else {
        tl.from(title, { y: 16, autoAlpha: 0, duration: 0.6, clearProps: 'all' }, 0);
      }
      tl.from(itemsOf(step), { y: 18 * direction, autoAlpha: 0, duration: 0.6, stagger: 0.05, clearProps: 'transform,opacity,visibility' }, 0.12);
      return tl;
    }

    function goTo(target) {
      if (target === index || target < 0 || target >= steps.length) return;
      const running = timeline;
      running?.progress(1);
      running?.stepIn?.progress(1);

      const direction = target > index ? 1 : -1;
      const from = steps[index];
      const to = steps[target];
      clearError(from);
      index = target;
      changedAt = performance.now();

      const settle = () => {
        const title = to.querySelector('.form-step__title');
        title.focus({ preventScroll: true });
        // Op mobiel kan de vraag boven het scherm staan na een lange stap
        const top = card.getBoundingClientRect().top;
        if (top < 0) {
          const y = top + window.scrollY - 90;
          if (typeof lenis !== 'undefined' && lenis) lenis.scrollTo(y, { duration: 0.8 });
          else window.scrollTo({ top: y });
        }
      };

      if (!canAnimate()) {
        if (bar) bar.style.transform = `scaleX(${progress()})`;
        showStep();
        settle();
        return;
      }

      const startHeight = stage.offsetHeight;
      const outgoing = [from.querySelector('.form-step__title'), ...itemsOf(from)];
      timeline = gsap.timeline({ onComplete: () => gsap.set(stage, { clearProps: 'height' }) });
      timeline.to(bar, { scaleX: progress(), duration: 0.8 }, 0);
      timeline.to(outgoing, { y: -12 * direction, autoAlpha: 0, duration: 0.25, stagger: 0.02, ease: 'power2.in' }, 0);
      timeline.add(() => {
        gsap.set(outgoing, { clearProps: 'transform,opacity,visibility' });
        showStep();
        gsap.set(stage, { height: 'auto' });
        const endHeight = stage.offsetHeight;
        gsap.fromTo(stage, { height: startHeight }, { height: endHeight, duration: 0.5, clearProps: 'height' });
        timeline.stepIn = stepIn(to, direction);
        settle();
      });
    }

    // Op desktop even hoog als de langste stap, zodat de knop op zijn plek blijft
    function reserveHeight() {
      stage.style.minHeight = '';
      if (!window.matchMedia('(min-width: 992px)').matches || !stage.offsetWidth) return;
      const heights = steps.map((step) => {
        const active = step.classList.contains('is-active');
        step.classList.add('is-active');
        const group = step.querySelector('[data-form-for]');
        const lone = group && !step.querySelector('[data-form-for].is-active');
        if (lone) group.classList.add('is-active');
        const height = step.offsetHeight;
        if (lone) group.classList.remove('is-active');
        if (!active) step.classList.remove('is-active');
        return height;
      });
      stage.style.minHeight = `${Math.max(...heights)}px`;
    }

    // ---------- Versturen ----------
    const done = card.querySelector('.w-form-done');
    const fail = card.querySelector('.w-form-fail');

    // Webflow zet de verstuurknop uit tot de spamcontrole (Turnstile) klaar is
    function whenReady(callback, tries = 40) {
      if (!submit.disabled || tries === 0) return callback();
      setTimeout(() => whenReady(callback, tries - 1), 200);
    }

    function trySubmit() {
      if (sending || !validate(steps[index])) return;
      sending = true;
      if (fail) fail.style.display = 'none';
      send?.classList.add('is-busy');
      whenReady(() => {
        submit.disabled = false;
        if (webflowForms()) form.requestSubmit(submit);
        else sendToWebflow(form);
      });
    }

    const proceed = () => (index < steps.length - 1 ? advance() : trySubmit());

    // Enter gaat eerst naar de volgende stap. Zelf afhandelen: de browser doet niets
    // met Enter zolang de verstuurknop uit staat (wachten op Turnstile)
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.target.matches('input')) return;
      e.preventDefault();
      proceed();
    });

    // Vangnet: nooit versturen buiten onze eigen controle om
    form.addEventListener(
      'submit',
      (e) => {
        if (sending) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        proceed();
      },
      true
    );

    function advance() {
      // Een dubbelklik mag geen stap overslaan
      if (performance.now() - changedAt < 600) return;
      if (!validate(steps[index])) return;
      if (steps[index].dataset.formStep === 'wie') syncQuestions();
      goTo(index + 1);
    }

    // De Primary Button is een link; met role=button hoort ook de spatiebalk erbij
    const asButton = (link, action) => {
      if (!link) return;
      link.setAttribute('role', 'button');
      link.removeAttribute('aria-current');
      link.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        action();
      });
      link.addEventListener('keydown', (e) => {
        if (e.key !== ' ') return;
        e.preventDefault();
        action();
      });
    };
    asButton(next?.querySelector('a'), advance);
    asButton(send?.querySelector('a'), trySubmit);
    back?.addEventListener('click', (e) => {
      e.preventDefault();
      goTo(index - 1);
    });

    form.addEventListener('input', (e) => {
      const step = e.target.closest('[data-form-step]');
      if (step) clearError(step);
    });
    form.addEventListener('change', (e) => {
      if (e.target.name === checked(stepByKey('wie'))?.name) syncQuestions();
    });

    // Bevestiging met de voornaam; Webflow toont .w-form-done na het versturen
    const isShown = (el) => el && el.style.display === 'block';
    let doneShown = false;
    const watch = new MutationObserver(() => {
      if (isShown(done) && !doneShown) {
        doneShown = true;
        const first = field('naam').value.trim().split(/\s+/)[0];
        const title = done.querySelector('.contact__success-title');
        if (title && first) title.textContent = `Dank je, ${first}.`;
        if (canAnimate()) gsap.from(done.querySelectorAll('h3, p'), { y: 16, autoAlpha: 0, duration: 0.7, stagger: 0.1, clearProps: 'all' });
      }
      if (isShown(fail)) {
        sending = false;
        send?.classList.remove('is-busy');
        form.dispatchEvent(new CustomEvent('contact:fail'));
      }
    });
    [done, fail].filter(Boolean).forEach((el) => watch.observe(el, { attributes: true, attributeFilter: ['style'] }));

    // ---------- Herkomst ----------
    const source = contactSource(previousPath);
    if (source) {
      const via = field('binnengekomen-via');
      if (via) via.value = source.label;
      const choice = source.who && root.querySelector(`[data-form-step="wie"] input[value="${source.who}"]`);
      if (choice) {
        choice.checked = true;
        if (hint) hint.textContent = `Je keek net bij ${source.label}, dus ik heb alvast iets voor je aangeklikt. Klopt het niet, kies dan gerust iets anders.`;
      }
    }

    // ---------- Start ----------
    syncQuestions();
    showStep();
    root.classList.add('is-ready');
    reserveHeight();
    document.fonts?.ready.then(reserveHeight);
    let width = window.innerWidth;
    window.addEventListener('resize', () => {
      if (window.innerWidth === width || !card.isConnected) return;
      width = window.innerWidth;
      reserveHeight();
    });

    if (canAnimate()) {
      gsap.set(bar, { transformOrigin: '0% 50%' });
      timeline = gsap.timeline({ delay: introDelay });
      timeline.fromTo(bar, { scaleX: 0 }, { scaleX: progress(), duration: 1 }, 0);
      timeline.add(stepIn(steps[0]), 0);
    } else if (bar) {
      bar.style.transformOrigin = '0% 50%';
      bar.style.transform = `scaleX(${progress()})`;
    }
  });
}

const webflowForms = () => {
  try {
    return window.Webflow?.require('forms');
  } catch (e) {
    return null;
  }
};

// Webflow levert zijn formulierscript alleen mee op pagina's met een formulier. Komt
// iemand via een overgang binnen, dan ontbreekt het en zou de browser de pagina gewoon
// herladen zonder iets te versturen. Dan sturen we zelf hetzelfde bericht naar Webflow.
async function sendToWebflow(form) {
  const html = document.documentElement;
  const body = new URLSearchParams({
    name: form.dataset.name || form.name,
    pageId: form.dataset.wfPageId || '',
    elementId: form.dataset.wfElementId || '',
    domain: html.dataset.wfDomain || '',
    collectionId: '',
    itemSlug: '',
    source: location.href,
    test: 'false',
    dolphin: 'false',
  });
  form.querySelectorAll('input, textarea').forEach((el) => {
    if (el.type === 'submit') return;
    const key = `fields[${encodeURIComponent(el.dataset.name || el.name)}]`;
    if (el.type !== 'radio') body.set(key, el.value.trim());
    else if (el.checked || !body.has(key)) body.set(key, el.checked ? el.value : '');
  });

  let success = false;
  try {
    const response = await fetch(`https://webflow.com/api/v1/form/${html.dataset.wfSite}`, { method: 'POST', body });
    success = response.ok && (await response.json()).code === 200;
  } catch (e) {}

  // Zelfde weergave als Webflow: bevestiging of foutmelding
  const wrapper = form.closest('.w-form');
  const done = wrapper.querySelector('.w-form-done');
  const fail = wrapper.querySelector('.w-form-fail');
  done.style.display = success ? 'block' : 'none';
  fail.style.display = success ? 'none' : 'block';
  if (success) form.style.display = 'none';
  const message = success ? done : fail;
  message.tabIndex = -1;
  message.focus();
}

// Webflow start de spamcontrole (Turnstile) alleen bij een echte paginalading. Na een
// overgang doen we dat zelf; het antwoord gaat als veld in het formulier mee.
let turnstileScript = null;

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  turnstileScript =
    turnstileScript ||
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  return turnstileScript;
}

function connectWebflowForm(container) {
  const form = container.querySelector('[data-contact-form] form');
  if (!container.querySelector('.w-form')) return;
  webflowForms()?.ready();
  if (!form) return;

  const submit = form.querySelector('[type="submit"]');
  const release = () => (submit.disabled = false);
  const sitekey = form.dataset.turnstileSitekey;
  if (!sitekey) return release();

  loadTurnstile()
    .then(() => {
      if (!form.isConnected || form.querySelector('[name="cf-turnstile-response"]')) return;
      submit.disabled = true;
      const holder = document.createElement('div');
      form.appendChild(holder);
      const widget = turnstile.render(holder, { sitekey, callback: release, 'error-callback': release });
      form.addEventListener('contact:fail', () => turnstile.reset(widget));
    })
    .catch(release);
}

document.addEventListener('DOMContentLoaded', () => initContact(document, { previousPath: previousPathFromReferrer() }));

if (window.barba) {
  // Al voor de overgang, zodat de nieuwe pagina meteen goed staat; de animatie
  // start als de pagina bijna vol in beeld is
  barba.hooks.beforeEnter((data) => {
    if (!data.current?.container) return;
    initContact(data.next.container, { previousPath: data.current.url?.path, introDelay: 1.1 });
  });
  barba.hooks.afterEnter((data) => {
    if (data.current?.container) connectWebflowForm(data.next.container);
  });
}
