/**
 * A spring without bounce, solved exactly, so it behaves the same at any frame rate.
 * It keeps its speed when the target changes halfway, which is what makes an interrupted movement feel natural.
 */
export interface Spring { value: number; speed: number }

export const spring = (value = 0): Spring => ({ value, speed: 0 });

/** `response` is roughly the time in seconds the movement takes. */
export function follow(state: Spring, target: number, response: number, delta: number) {
  const pull = (2 * Math.PI) / response;
  const step = Math.min(delta, 0.1);
  const away = state.value - target;
  const push = (state.speed + pull * away) * step;
  const decay = Math.exp(-pull * step);
  state.value = target + (away + push) * decay;
  state.speed = (state.speed - pull * push) * decay;
  return state.value;
}

export function rest(state: Spring, value: number) {
  state.value = value;
  state.speed = 0;
  return value;
}
