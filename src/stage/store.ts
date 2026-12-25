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
export const spin: Record<ModelId, { drag: number; hover: boolean; held: boolean }> = {
  'single-seater': { drag: 0, hover: false, held: false },
  'double-seater': { drag: 0, hover: false, held: false },
  junior: { drag: 0, hover: false, held: false },
  performance: { drag: 0, hover: false, held: false },
};

/** The garage on every frame: how far the lights have come up, and where each kart stands. */
export const garage = {
  power: 0,
  /** 0 while all three karts are shown, 1 with one of them up close. */
  close: 0,
  karts: [0, 1, 2].map(() => ({ x: 0, z: 0, scale: 1, tube: 0, light: 0 })),
};

/** Lets a pointer turn a kart. Vertical swipes still scroll the page. */
export function attachSpin(element: HTMLElement, id: ModelId) {
  let lastX = 0;
  const down = (event: PointerEvent) => {
    lastX = event.clientX;
    spin[id].held = true;
    element.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (!spin[id].held) return;
    spin[id].drag += (event.clientX - lastX) * 0.01;
    lastX = event.clientX;
  };
  const up = () => { spin[id].held = false; };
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
