import { useCallback, useEffect, useRef, type FocusEvent } from 'react';
import gsap from 'gsap';
import { karts, type KartId } from '@/data/karts';
import { reducedMotion } from '@/stage/capabilities';
import { attachSpin, setStage, spin, useStage } from '@/stage/store';

const still = (id: KartId) => `/images/kart-${id}.webp`;
const lines = { back: 'M14.5 5.5 8 12l6.5 6.5', forward: 'M9.5 5.5 16 12l-6.5 6.5', open: 'M12 5.5v13M5.5 12h13' };
const Icon = ({ line }: { line: keyof typeof lines }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={lines[line]} /></svg>;
/** The detail mark, drawn the same in the list and on the kart. */
const Mark = () => <svg className="kart-fact-mark" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" /><circle cx="9" cy="9" r="3" /></svg>;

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
  /** -1 or 1 when moving between karts, 0 when coming from all three. */
  const direction = useRef(0);

  const open = useCallback((id: KartId) => {
    spin[id].hover = false;
    direction.current = 0;
    history.pushState({ kart: id }, '');
    setStage({ selected: id });
  }, []);
  // Moving along the row keeps one step in the browser's history, so Back always returns to all three.
  const at = karts.findIndex((k) => k.id === selected);
  const step = useCallback((by: -1 | 1) => {
    const next = karts[at + by];
    if (!next) return;
    direction.current = by;
    history.replaceState({ kart: next.id }, '');
    setStage({ selected: next.id });
  }, [at]);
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
      if (!previous.current) back.current?.focus({ preventScroll: true });
      previous.current = selected;
      const release = turntable.current ? attachSpin(turntable.current, selected) : undefined;
      const keys = (event: KeyboardEvent) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === 'Escape') close();
        if (event.key === 'ArrowLeft') step(-1);
        if (event.key === 'ArrowRight') step(1);
      };
      addEventListener('keydown', keys);
      if (!reducedMotion() && panel.current) {
        // The text comes from the side its kart comes from.
        gsap.fromTo(panel.current.children, { autoAlpha: 0, x: direction.current * 36, y: direction.current ? 0 : 16, filter: 'blur(8px)' },
          { autoAlpha: 1, x: 0, y: 0, filter: 'blur(0px)', duration: 0.5, stagger: 0.06, delay: direction.current ? 0.08 : 0.2, ease: 'power3.out', overwrite: true, clearProps: 'filter,transform' });
      }
      return () => { release?.(); removeEventListener('keydown', keys); };
    }
    const last = previous.current;
    previous.current = null;
    if (!last) return;
    if (!reducedMotion()) gsap.fromTo('.kart-name, [data-karts-heading]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45, delay: 0.15, stagger: 0.05, ease: 'power2.out', clearProps: 'all' });
    // After Back, the browser moves focus itself. Wait for that before returning to the kart that was open.
    const timer = setTimeout(() => buttons.current[last]?.focus({ preventScroll: true }), 80);
    return () => clearTimeout(timer);
  }, [selected, close, step]);

  // Pointing at a detail turns the kart to show it. Without the live model the details are plain text.
  const live = Boolean(kart && ready[kart.id] && tier !== 'static');
  // A mouse already points by resting on a detail, so its click must not undo that. Touch and keyboard switch it on and off.
  const byMouse = useRef(false);
  const point = (label: string | null) => setStage({ part: label });

  /** The garage light follows a mouse, a finger or keyboard focus. */
  const light = (id: KartId) => {
    const on = () => { spin[id].hover = true; };
    const off = () => { spin[id].hover = false; };
    return {
      onPointerEnter: on, onPointerLeave: off, onPointerCancel: off, onBlur: off,
      onFocus: (event: FocusEvent<HTMLElement>) => { if (event.currentTarget.matches(':focus-visible')) on(); },
    };
  };

  return (
    <div className="relative flex h-full flex-col px-[var(--gutter)] pt-[calc(var(--nav)+clamp(0.25rem,2svh,1.5rem))] pb-[max(clamp(1.25rem,4.5svh,3rem),env(safe-area-inset-bottom))]" data-kart-stage>
      {kart ? (
        <>
          <div className="kart-bar">
            <button ref={back} type="button" onClick={close} className="back control type-label"><Icon line="back" /><span>All karts</span></button>
            <div className="kart-switch" role="group" aria-label="Other karts">
              {([[-1, 'Previous kart', 'back'], [1, 'Next kart', 'forward']] as const).map(([by, name, line]) => {
                const to = karts[at + by];
                return <button key={by} type="button" className="control" aria-disabled={!to} aria-label={to ? `${name}: ${to.name}` : name} onClick={() => step(by)}><Icon line={line} /></button>;
              })}
            </div>
          </div>
          <div className="kart-detail">
            <div ref={turntable} data-slot="detail" className="spinner relative h-full min-h-0">
              <img src={still(kart.id)} alt="" data-ready={Boolean(ready[kart.id])} className="kart-still pointer-events-none absolute inset-0 h-full w-full object-contain" />
            </div>
            <div ref={panel} className="relative z-10" aria-live="polite">
              <h3 className="type-title">{kart.name}</h3>
              <p className="type-body mt-(--gap-text) max-w-[52ch] text-chalk">{kart.description}</p>
              <ul className="kart-facts type-body" aria-label="Details" data-facts onPointerLeave={(event) => { if (event.pointerType === 'mouse') point(null); }}>
                {kart.details.map(({ label, value }) => {
                  const text = <><span className="type-label kart-fact-name">{label}</span><span>{value}</span>{live && <Mark />}</>;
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
            <g data-leader-mark><circle r="9" /><circle r="3.5" /></g>
          </svg>
        </>
      ) : (
        <>
          <div className="relative z-10 w-fit" data-karts-heading>
            <h2 id="karts-title" className="type-title">Our kart designs</h2>
            <p className="type-lead mt-1 text-grit short:hidden">Select a kart to look closer.</p>
          </div>
          <ul className="kart-grid">
            {karts.map(({ id, name }) => (
              <li key={id} className="min-h-0">
                <button type="button" ref={(element) => { buttons.current[id] = element; }} onClick={() => open(id)} aria-label={`${name}: view details`}
                  {...light(id)}
                  className="kart-slot">
                  <span className="kart-space">
                    <span data-slot={id} className="kart-place">
                      <img src={still(id)} alt="" loading="lazy" data-ready={Boolean(ready[id])} className="kart-still absolute inset-0 h-full w-full object-contain" />
                    </span>
                  </span>
                  {/* The sign stays with the last word when a name takes two lines. */}
                  <span className="type-heading kart-name">
                    {name.slice(0, name.lastIndexOf(' ') + 1)}
                    <span className="whitespace-nowrap">{name.slice(name.lastIndexOf(' ') + 1)}<span className="kart-open"><Icon line="open" /></span></span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
