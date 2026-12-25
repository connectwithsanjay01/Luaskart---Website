import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { reducedMotion } from '@/stage/capabilities';
import { canDrive, smooth } from '@/stage/drive';
import { attachSpin, setStage } from '@/stage/store';

gsap.registerPlugin(ScrollTrigger, SplitText);

const root = document.documentElement;
const one = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector);
const all = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];
const still = reducedMotion();
const hiddenLetter = { autoAlpha: 0, y: 10, filter: 'blur(12px)' };
const shownLetter = { autoAlpha: 1, y: 0, filter: 'blur(0px)' };

/** Letters sharpen into place one after another. */
function revealLetters(element: HTMLElement, delay = 0) {
  const split = SplitText.create(element, { type: 'words,chars' });
  return gsap.fromTo(split.chars, hiddenLetter, {
    ...shownLetter, duration: 0.6, delay, stagger: { amount: Math.min(0.7, split.chars.length * 0.03) }, ease: 'power2.out',
    onComplete: () => split.revert(),
  });
}

/** Words follow each other in, at reading pace. */
function revealWords(element: HTMLElement, delay = 0) {
  const split = SplitText.create(element, { type: 'words', aria: 'none' });
  return gsap.fromTo(split.words, { ...hiddenLetter, filter: 'blur(10px)' }, {
    ...shownLetter, duration: 0.5, delay, stagger: { amount: Math.min(1.1, split.words.length * 0.06) }, ease: 'power2.out',
    onComplete: () => split.revert(),
  });
}

/* ---------- Logo introduction, then the hero ---------- */
function revealHero(afterIntro = false) {
  root.classList.remove('intro-on');
  setStage({ introDone: true });
  if (still) return;
  const title = one('[data-hero-title]');
  if (title) revealLetters(title, 0.35);
  const text = one('[data-hero-text]');
  if (text) revealWords(text, 0.9);
  // The emblem has just landed in the bar. The rest of the bar appears around it.
  if (afterIntro) gsap.from('[data-nav-part], [data-nav-marker]', { autoAlpha: 0, duration: 0.6, delay: 0.55, stagger: 0.05, ease: 'power2.out', clearProps: 'opacity,visibility' });
  gsap.from('[data-hero-button]', { autoAlpha: 0, y: 14, duration: 0.5, delay: 1.35, ease: 'power2.out', clearProps: 'all' });
}

function playIntro() {
  const intro = one('[data-intro]');
  if (!root.classList.contains('intro-on') || !intro) return revealHero();
  const skip = one<HTMLButtonElement>('[data-intro-skip]')!;
  const main = one('main')!;
  main.inert = true;

  const playing = (selector: string, name: string) => one(selector)!.getAnimations().find((animation) => (animation as CSSAnimation).animationName === name);
  const end = () => { root.classList.remove('docking'); intro.remove(); };
  const finish = (skipped: boolean) => {
    if (!root.classList.contains('intro-on')) return;
    main.inert = false;
    try { sessionStorage.setItem('intro', 'seen'); } catch { /* Storage can be blocked. */ }
    intro.classList.add('is-leaving');
    const docking = skipped ? null : playing('[data-intro-logo]', 'logo-dock');
    if (docking) {
      // The emblem is still on its way to the corner. The page's own copy takes over when it lands.
      root.classList.add('docking');
      docking.finished.then(end, end);
    } else {
      intro.classList.add('is-skipped');
      setTimeout(end, 380);
    }
    revealHero(true);
  };

  // The movement itself is in global.css. It may already have ended if this script arrived late.
  const leaving = playing('[data-intro-back]', 'back-out');
  if (leaving) leaving.finished.then(() => finish(false), () => finish(true));
  else finish(true);
  skip.addEventListener('click', () => finish(true));
  addEventListener('keydown', (event) => { if (event.key === 'Escape') finish(true); }, { once: true });
  skip.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
}

/* ---------- Scroll reveals ---------- */
function setUpReveals() {
  if (still) return;
  for (const element of all('[data-reveal]')) {
    // Anything already on screen stays as it is.
    if (element.getBoundingClientRect().top < innerHeight) continue;
    const kind = element.dataset.reveal;
    gsap.set(element, { autoAlpha: 0 });
    ScrollTrigger.create({
      trigger: element, start: 'top 82%', once: true,
      onEnter: () => {
        gsap.set(element, { clearProps: 'opacity,visibility' });
        if (kind === 'letters') revealLetters(element);
        else if (kind === 'words') revealWords(element);
        else gsap.from(kind === 'rows' ? element.querySelectorAll('.social-link > *') : element.children, { autoAlpha: 0, x: -14, duration: 0.45, stagger: kind === 'rows' ? 0.025 : 0.05, ease: 'power2.out', clearProps: 'all' });
      },
    });
  }
  // The opening text leaves before the kart crosses to its lane.
  if (canDrive()) gsap.fromTo('.hero-copy', { opacity: 1 }, { opacity: 0, ease: 'none', scrollTrigger: { trigger: '#home', start: '18% top', end: '46% top', scrub: true } });
  gsap.fromTo('[data-trophies]', { opacity: 0.45 }, { opacity: 0.95, ease: 'none', scrollTrigger: { trigger: '#achievements', start: 'top 70%', end: 'top 10%', scrub: true } });
}

/* ---------- Which 3D scene shows, and which section is current ---------- */
function trackScroll() {
  const [vision, achievements] = all('[data-cover]');
  const links = new Map(all<HTMLAnchorElement>('.nav-link').map((link) => [link.hash.slice(1), link]));
  const sections = all('[data-section]');
  const karts = one('[data-karts]')!;
  const blackout = one('[data-blackout]')!;
  const marker = one('[data-nav-marker]')!;
  const nav = one('[data-nav]')!;
  const contact = one('#contact')!;
  const stage = one('.stage')!;
  let queued = false;
  /** With 3D the track fades to black and the garage lights come up. Without it the next section is simply uncovered. */
  const inGarage = () => {
    const { top, bottom } = vision.getBoundingClientRect();
    return canDrive() ? bottom < innerHeight * 0.92 : top <= 0;
  };
  const update = () => {
    queued = false;
    const { top, bottom } = vision.getBoundingClientRect();
    const garage = inGarage();
    const cover = achievements.getBoundingClientRect().top;
    setStage({ scene: cover <= 0 ? 'none' : garage ? 'karts' : 'hero' });
    // The results slide over the garage, which steps back and dims, like one sheet laid on another.
    const back = canDrive() && garage ? Math.min(1, Math.max(0, 1 - cover / innerHeight)) : 0;
    const shrink = back ? `scale(${1 - back * 0.07})` : '';
    stage.style.transform = shrink;
    stage.toggleAttribute('data-back', back > 0);
    const front = one('[data-kart-stage]');
    if (front) front.style.transform = shrink;
    if (top < innerHeight * 0.9) setStage({ loadShowcase: true });
    if (bottom < innerHeight * (canDrive() ? 0.92 : 0.55)) setStage({ uncovered: true });
    karts.toggleAttribute('data-lit', garage);
    blackout.style.opacity = String(!canDrive() || garage ? back * 0.6 : 1 - smooth(innerHeight * 0.95, innerHeight * 1.3, bottom));

    const line = innerHeight * 0.45;
    const atEnd = innerHeight + scrollY >= root.scrollHeight - 4;
    let current = atEnd ? sections.at(-1) : sections.findLast((section) => section.getBoundingClientRect().top <= line);
    // Once the garage is lit, that is where the reader is.
    if (garage && canDrive() && current === vision) current = one('#karts')!;
    nav.toggleAttribute('data-top', scrollY < 24);
    const edge = contact.getBoundingClientRect().top, bar = nav.offsetHeight;
    nav.style.setProperty('--yellow-from', `${gsap.utils.clamp(0, bar * 2, edge)}px`);
    nav.toggleAttribute('data-on-yellow', edge < bar / 2);
    nav.toggleAttribute('data-in-yellow', edge < -16);
    links.forEach((link, id) => {
      if (id !== current?.id) return link.removeAttribute('aria-current');
      link.setAttribute('aria-current', 'true');
      const { left } = marker.getBoundingClientRect();
      const { left: from, width } = link.firstElementChild!.getBoundingClientRect();
      marker.style.clipPath = `inset(0 ${marker.offsetWidth - (from - left) - width}px 0 ${from - left}px round 1px)`;
    });
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  // The showcase sits beneath its neighbours while they slide over it. Focus must never land on a covered kart.
  one('[data-karts]')?.addEventListener('focusin', () => {
    const covered = (canDrive() ? !inGarage() : vision.getBoundingClientRect().bottom > 1) || achievements.getBoundingClientRect().top < innerHeight - 1;
    if (covered) one('#karts')?.scrollIntoView();
  });
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  update();
  // Link widths change once the real font is there.
  document.fonts.ready.then(queue);
}

/* ---------- The menu on narrow windows ---------- */
function setUpMenu() {
  const nav = one('[data-nav]')!;
  const toggle = one('[data-nav-toggle]')!;
  const rest = [one('main')!, one('footer')!, one('.skip-link')!];
  const show = (open: boolean) => {
    nav.toggleAttribute('data-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.firstElementChild!.textContent = open ? 'Close' : 'Menu';
    root.classList.toggle('menu-open', open);
    rest.forEach((element) => { element.inert = open; });
  };
  const isOpen = () => nav.hasAttribute('data-open');
  toggle.addEventListener('click', () => show(!isOpen()));
  // Closed first, so the page can scroll to the section that was chosen.
  nav.addEventListener('click', (event) => { if (isOpen() && (event.target as Element).closest('a')) show(false); });
  addEventListener('keydown', (event) => { if (event.key === 'Escape' && isOpen()) { show(false); toggle.focus(); } });
  addEventListener('resize', () => { if (isOpen() && !toggle.offsetWidth) show(false); });
}

const heroSpin = one('[data-spin="single-seater"]');
if (heroSpin) attachSpin(heroSpin, 'single-seater');
trackScroll();
setUpMenu();
setUpReveals();
playIntro();
