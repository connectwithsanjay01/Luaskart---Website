import { useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { karts, type KartId } from '@/data/karts';
import { reducedMotion } from '@/stage/capabilities';
import { attachSpin, setStage, spin, useStage } from '@/stage/store';

const still = (id: KartId) => `/images/kart-${id}.webp`;

export default function KartShowcase() {
  const selected = useStage((s) => s.selected);
  const ready = useStage((s) => s.ready);
  const kart = karts.find((k) => k.id === selected);
  const buttons = useRef<Partial<Record<KartId, HTMLButtonElement | null>>>({});
  const back = useRef<HTMLButtonElement>(null);
  const turntable = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef<KartId | null>(null);

  const open = useCallback((id: KartId) => {
    spin[id].hover = false;
    history.pushState({ kart: id }, '');
    setStage({ selected: id });
  }, []);
  // The browser's own Back button closes the detail view too.
  const close = useCallback(() => { if (history.state?.kart) history.back(); else setStage({ selected: null }); }, []);

  useEffect(() => {
    if (history.state?.kart) history.replaceState(null, '');
    const pop = () => setStage({ selected: (history.state?.kart as KartId | undefined) ?? null });
    addEventListener('popstate', pop);
    return () => removeEventListener('popstate', pop);
  }, []);

  useEffect(() => {
    if (selected) {
      previous.current = selected;
      back.current?.focus({ preventScroll: true });
      const release = turntable.current ? attachSpin(turntable.current, selected) : undefined;
      const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
      addEventListener('keydown', escape);
      if (!reducedMotion() && panel.current) {
        gsap.fromTo(panel.current.children, { autoAlpha: 0, y: 18, filter: 'blur(8px)' },
          { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.55, stagger: 0.07, delay: 0.2, ease: 'power2.out', clearProps: 'filter' });
      }
      return () => { release?.(); removeEventListener('keydown', escape); };
    }
    const last = previous.current;
    previous.current = null;
    if (!last) return;
    // After Back, the browser moves focus itself. Wait for that before returning to the kart that was open.
    const timer = setTimeout(() => buttons.current[last]?.focus({ preventScroll: true }), 80);
    return () => clearTimeout(timer);
  }, [selected, close]);

  return (
    <div className="relative flex h-full flex-col px-[clamp(1.25rem,3vw,3.5rem)] pt-[clamp(1.25rem,5svh,3.5rem)] pb-[calc(var(--nav)+0.75rem)]" data-kart-stage>
      {kart ? (
        <>
          <button ref={back} type="button" onClick={close}
            className="relative z-10 inline-flex min-h-12 items-center gap-3 self-start pr-4 text-[1.0625rem] font-medium text-chalk hover:text-livery">
            <svg width="28" height="20" viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M11 2 3 10l8 8M3 10h24" /></svg>
            All karts
          </button>
          <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1.05fr)_auto] gap-4 wide:grid-cols-[1.35fr_1fr] wide:grid-rows-1 wide:items-center wide:gap-10">
            <div ref={turntable} data-slot="detail" className="spinner relative h-full min-h-0">
              <img src={still(kart.id)} alt="" data-ready={Boolean(ready[kart.id])} className="kart-still pointer-events-none absolute inset-0 h-full w-full object-contain" />
            </div>
            <div ref={panel} className="max-w-[34rem]" aria-live="polite">
              <h3 className="text-[clamp(2.3rem,4.6vw,4.75rem)] short:text-[1.75rem]">{kart.name}</h3>
              <p className="mt-4 text-[clamp(1rem,1.3vw,1.2rem)] leading-relaxed text-chalk short:mt-2 short:text-[0.9375rem] short:leading-snug">{kart.description}</p>
              <dl className="mt-5 grid gap-x-8 gap-y-2 text-[1rem] short:mt-3 short:gap-y-1 short:text-[0.9375rem] sm:grid-cols-[auto_1fr]">
                {kart.details.map(({ label, value }) => (
                  <div key={label} className="contents max-sm:flex max-sm:gap-3">
                    <dt className="font-semibold text-livery max-sm:min-w-16">{label}</dt>
                    <dd className="text-chalk">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </>
      ) : (
        <>
          <h2 id="karts-title" className="text-center text-[clamp(2.4rem,6vw,5.5rem)]">Our kart designs</h2>
          <ul className="grid min-h-0 flex-1 grid-rows-3 wide:grid-cols-3 wide:grid-rows-1">
            {karts.map(({ id, name }) => (
              <li key={id} className="min-h-0">
                <button type="button" ref={(element) => { buttons.current[id] = element; }} onClick={() => open(id)} aria-label={`${name}: view details`}
                  onPointerEnter={(event) => { if (event.pointerType === 'mouse') spin[id].hover = true; }} onPointerLeave={() => { spin[id].hover = false; }}
                  className="kart-slot flex h-full w-full flex-col items-center wide:justify-center">
                  <span data-slot={id} className="relative block min-h-0 w-full flex-1 wide:max-h-[56svh]">
                    <img src={still(id)} alt="" loading="lazy" data-ready={Boolean(ready[id])} className="kart-still absolute inset-0 h-full w-full object-contain" />
                  </span>
                  <span className="race kart-name text-[clamp(1.4rem,2.5vw,2.4rem)]">{name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
