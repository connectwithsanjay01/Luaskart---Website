import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { reducedMotion } from '@/stage/capabilities';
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
function revealHero() {
  root.classList.remove('intro-on');
  setStage({ introDone: true });
  if (still) return;
  const title = one('[data-hero-title]');
  if (title) revealLetters(title, 0.35);
  const text = one('[data-hero-text]');
  if (text) revealWords(text, 0.9);
  gsap.from('[data-hero-button]', { autoAlpha: 0, y: 14, duration: 0.5, delay: 1.35, ease: 'power2.out', clearProps: 'all' });
}

function playIntro() {
  const intro = one('[data-intro]');
  if (!root.classList.contains('intro-on') || !intro) return revealHero();
  const skip = one<HTMLButtonElement>('[data-intro-skip]')!;
  const main = one('main')!;
  main.inert = true;

  const finish = () => {
    if (!root.classList.contains('intro-on')) return;
    main.inert = false;
    try { sessionStorage.setItem('intro', 'seen'); } catch { /* Storage can be blocked. */ }
    intro.classList.add('is-leaving');
    revealHero();
    setTimeout(() => intro.remove(), 750);
  };

  // The movement itself is in global.css. It may already have ended if this script arrived late.
  const logo = one('[data-intro-logo]')!;
  const leaving = logo.getAnimations().find((animation) => (animation as CSSAnimation).animationName === 'logo-out');
  if (leaving) leaving.finished.then(finish, finish);
  else finish();
  skip.addEventListener('click', finish);
  addEventListener('keydown', (event) => { if (event.key === 'Escape') finish(); }, { once: true });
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
        else gsap.from(element.children, { autoAlpha: 0, x: -14, duration: 0.45, stagger: 0.05, ease: 'power2.out', clearProps: 'all' });
      },
    });
  }
  gsap.fromTo('[data-trophies]', { opacity: 0.45 }, { opacity: 0.95, ease: 'none', scrollTrigger: { trigger: '#achievements', start: 'top 70%', end: 'top 10%', scrub: true } });
  gsap.fromTo('[data-drift]', { xPercent: 0 }, { xPercent: -26, ease: 'none', scrollTrigger: { trigger: '#contact', start: 'top bottom', end: 'bottom bottom', scrub: 0.6 } });
}

/* ---------- Which 3D scene shows, and which section is current ---------- */
function trackScroll() {
  const [vision, achievements] = all('[data-cover]');
  const links = new Map(all<HTMLAnchorElement>('.site-nav a').map((link) => [link.hash.slice(1), link]));
  const sections = all('[data-section]');
  let queued = false;
  const update = () => {
    queued = false;
    const covered = (element: HTMLElement) => element.getBoundingClientRect().top <= 0;
    setStage({ scene: covered(achievements) ? 'none' : covered(vision) ? 'karts' : 'hero' });
    if (vision.getBoundingClientRect().top < innerHeight * 0.9) setStage({ loadShowcase: true });

    if (vision.getBoundingClientRect().bottom < innerHeight * 0.55) setStage({ uncovered: true });

    const line = innerHeight * 0.45;
    const atEnd = innerHeight + scrollY >= root.scrollHeight - 4;
    const current = atEnd ? sections.at(-1) : sections.findLast((section) => section.getBoundingClientRect().top <= line);
    links.forEach((link, id) => {
      if (id === current?.id) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  // The showcase sits beneath its neighbours while they slide over it. Focus must never land on a covered kart.
  one('[data-karts]')?.addEventListener('focusin', () => {
    const covered = vision.getBoundingClientRect().bottom > 1 || achievements.getBoundingClientRect().top < innerHeight - 1;
    if (covered) one('#karts')?.scrollIntoView();
  });
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  update();
}

const heroSpin = one('[data-spin="single-seater"]');
if (heroSpin) attachSpin(heroSpin, 'single-seater');
trackScroll();
setUpReveals();
playIntro();
