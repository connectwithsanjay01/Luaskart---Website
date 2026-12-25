import { useSyncExternalStore } from 'react';
import type { KartId } from '@/data/karts';

export type ModelId = 'single-seater' | KartId;
/** static: still images only. light: smaller models. detail: full models where they are seen up close. */
export type Tier = 'static' | 'light' | 'detail';

export interface StageState {
  scene: 'hero' | 'karts' | 'none';
  selected: KartId | null;
  introDone: boolean;
  loadShowcase: boolean;
  /** True once the showcase is at least half visible, so the karts start turning in view. */
  uncovered: boolean;
  tier: Tier | null;
  /** The detail being pointed out on the selected kart. */
  part: string | null;
  ready: Partial<Record<ModelId, boolean>>;
}

let state: StageState = {
  scene: 'hero', selected: null, introDone: false, loadShowcase: false, uncovered: false, tier: null, part: null, ready: {},
};
const listeners = new Set<() => void>();

export const getStage = () => state;

export function setStage(patch: Partial<StageState>) {
  const changed = (Object.keys(patch) as (keyof StageState)[]).some((key) => state[key] !== patch[key]);
  if (!changed) return;
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function subscribeStage(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useStage<T>(select: (state: StageState) => T): T {
  return useSyncExternalStore(subscribeStage, () => select(state), () => select(state));
}

export function markReady(id: ModelId, ready: boolean) {
  if (Boolean(state.ready[id]) !== ready) setStage({ ready: { ...state.ready, [id]: ready } });
}

/** Per-frame values that must not trigger React renders. */
const turning = () => ({ drag: 0, speed: 0, idle: 1, hover: false, held: false });
export const spin: Record<ModelId, ReturnType<typeof turning>> = {
  'single-seater': turning(), 'double-seater': turning(), junior: turning(), performance: turning(),
};

/** A released kart keeps turning and slows down like a real turntable. Its own slow turn then eases back in. */
export function coast(id: ModelId, delta: number) {
  const state = spin[id];
  if (state.held) { state.idle = 0; return; }
  state.drag += state.speed * delta;
  state.speed *= Math.exp(-delta * 2.4);
  if (Math.abs(state.speed) < 0.02) state.speed = 0;
  state.idle += ((state.speed ? 0 : 1) - state.idle) * (1 - Math.exp(-delta * 1.4));
}

/** The garage on every frame: how far the lights have come up, and where each kart stands. */
export const garage = {
  power: 0,
  /** 0 while all three karts are shown, 1 with one of them up close. */
  close: 0,
  karts: [0, 1, 2].map(() => ({ x: 0, z: 0, scale: 1, tube: 0, light: 0, room: true })),
};

/** Lets a pointer turn a kart. Vertical swipes still scroll the page. */
export function attachSpin(element: HTMLElement, id: ModelId) {
  let lastX = 0;
  let lastTime = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const down = (event: PointerEvent) => {
    lastX = event.clientX;
    lastTime = event.timeStamp;
    spin[id].held = true;
    spin[id].speed = 0;
    element.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (!spin[id].held) return;
    const turn = (event.clientX - lastX) * 0.01;
    const time = Math.max(1, event.timeStamp - lastTime) / 1000;
    spin[id].drag += turn;
    spin[id].speed += (turn / time - spin[id].speed) * 0.35;
    lastX = event.clientX;
    lastTime = event.timeStamp;
  };
  const up = (event?: PointerEvent) => {
    // Held still before letting go: nothing to carry on.
    if (calm || !event || event.timeStamp - lastTime > 70) spin[id].speed = 0;
    spin[id].speed = Math.max(-9, Math.min(9, spin[id].speed));
    spin[id].held = false;
  };
  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  element.addEventListener('pointerup', up);
  element.addEventListener('pointercancel', up);
  return () => {
    up();
    element.removeEventListener('pointerdown', down);
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerup', up);
    element.removeEventListener('pointercancel', up);
  };
}
