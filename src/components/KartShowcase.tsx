import { useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { karts, type KartId } from '@/data/karts';
import { reducedMotion } from '@/stage/capabilities';
import { attachSpin, setStage, spin, useStage } from '@/stage/store';

const still = (id: KartId) => `/images/kart-${id}.webp`;

export default function KartShowcase() {
  const selected = useStage((s) => s.selected);
  const ready = useStage((s) => s.ready);
  const tier = useStage((s) => s.tier);
  const part = useStage((s) => s.part);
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
    setStage({ part: null });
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

  // Pointing at a detail turns the kart to show it. Without the live model the details are plain text.
  const live = Boolean(kart && ready[kart.id] && tier !== 'static');
  // A mouse already points by resting on a detail, so its click must not undo that. Touch and keyboard switch it on and off.
  const byMouse = useRef(false);
  const point = (label: string | null) => setStage({ part: label });

  return (
    <div className="relative flex h-full flex-col px-[var(--gutter)] pt-[clamp(1.25rem,5svh,3.5rem)] pb-[calc(var(--nav)+0.75rem)]" data-kart-stage>
      {kart ? (
        <>
          <button ref={back} type="button" onClick={close}
            className="back relative z-10 inline-flex min-h-12 items-center gap-3 self-start type-label pr-4 text-chalk hover:text-livery">
            <svg width="28" height="20" viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M11 2 3 10l8 8M3 10h24" /></svg>
            All karts
          </button>
          <div className="kart-detail">
            <div ref={turntable} data-slot="detail" className="spinner relative h-full min-h-0">
              <img src={still(kart.id)} alt="" data-ready={Boolean(ready[kart.id])} className="kart-still pointer-events-none absolute inset-0 h-full w-full object-contain" />
            </div>
            <div ref={panel} className="relative z-10">
              <h3 className="type-title">{kart.name}</h3>
              <p className="type-body mt-(--gap-text) max-w-[52ch] text-chalk">{kart.description}</p>
              <ul className="kart-facts type-body" aria-label="Details" onPointerLeave={(event) => { if (event.pointerType === 'mouse') point(null); }}>
                {kart.details.map(({ label, value }) => {
                  const text = <><span className="type-label kart-fact-name">{label}</span><span>{value}</span></>;
                  return (
                    <li key={label}>
                      {live ? (
                        <button type="button" data-part={label} aria-pressed={part === label} className="kart-fact" title="Show on the kart"
                          onPointerDown={(event) => { byMouse.current = event.pointerType === 'mouse'; }}
                          onClick={(event) => point(part === label && (event.detail === 0 || !byMouse.current) ? null : label)}
                          onPointerEnter={(event) => { if (event.pointerType === 'mouse') point(label); }}>{text}</button>
                      ) : <div className="kart-fact">{text}</div>}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
          <svg className="leader" aria-hidden="true" data-on={Boolean(part)}>
            <path data-leader pathLength={1} key={part ?? 'none'} />
            <g data-leader-mark><circle r="8" /><circle r="2.5" /></g>
          </svg>
        </>
      ) : (
        <>
          <div className="relative z-10 wide:flex wide:items-baseline wide:justify-between wide:gap-8">
            <h2 id="karts-title" className="type-title">Our kart designs</h2>
            <p className="type-body text-grit max-wide:mt-1">Select a kart to look closer.</p>
          </div>
          <ul className="kart-grid">
            {karts.map(({ id, name }) => (
              <li key={id} className="min-h-0">
                <button type="button" ref={(element) => { buttons.current[id] = element; }} onClick={() => open(id)} aria-label={`${name}: view details`}
                  onPointerEnter={(event) => { if (event.pointerType === 'mouse') spin[id].hover = true; }} onPointerLeave={() => { spin[id].hover = false; }}
                  className="kart-slot">
                  <span className="kart-space">
                    <span data-slot={id} className="kart-place">
                      <img src={still(id)} alt="" loading="lazy" data-ready={Boolean(ready[id])} className="kart-still absolute inset-0 h-full w-full object-contain" />
                    </span>
                  </span>
                  <span className="type-heading kart-name">{name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
