/** Links the page layout to the overhead road scene, so the 3D road and the text on it move as one. */
export const KART = { length: 1.95, width: 1.3 };

interface Box { x: number; y: number; w: number; h: number }
export interface RoadPlan {
  /** Pixels per metre on the ground. */
  scale: number;
  /** Where the section starts and ends on the page, in pixels. */
  top: number;
  bottom: number;
  /** Starting boxes painted on the road. The second exists only where there is room beside the text. */
  first: Box;
  second: Box | null;
  /** The stretch of page in which the kart moves sideways, clear of the text. */
  change: [number, number];
  /** Inner edge of the kerb, from the left of the page. */
  kerb: number;
}

/** Shared with the road surface and the lights on every frame, without redrawing React. */
export const road = {
  plan: null as RoadPlan | null,
  scroll: 0,
  opacity: 0,
  /** The point on the ground that sits in the middle of the overhead view. */
  centre: { x: 0, z: 0 },
  /** Where the hero kart is now. The sun and its shadow follow it. */
  kart: { x: 0, z: 0 },
};

export const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Scrolling drives the kart only when movement is welcome. Set in Base.astro before the page is drawn. */
export const canDrive = () => document.documentElement.classList.contains('drive');

export function planRoad(): RoadPlan | null {
  const section = document.querySelector<HTMLElement>('#vision');
  const boxes = [...document.querySelectorAll<HTMLElement>('[data-road-slot]')].filter((element) => element.offsetWidth);
  const texts = [...document.querySelectorAll<HTMLElement>('[data-road-text]')];
  if (!section || !boxes.length || texts.length < 2 || !canDrive()) return null;
  const box = (element: HTMLElement): Box => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { x: left + scrollX + width / 2, y: top + scrollY + height / 2, w: width, h: height };
  };
  const frame = section.getBoundingClientRect();
  const first = box(boxes[0]);
  const scale = Math.min(first.h / (KART.length * 1.14), first.w / (KART.width * 1.2));
  const [upper, lower] = texts.map(box);
  const length = KART.length * scale;
  const clear = lower.y + lower.h / 2 + length * 0.5;
  return {
    scale, first, second: boxes[1] ? box(boxes[1]) : null,
    top: frame.top + scrollY, bottom: frame.bottom + scrollY,
    change: boxes[1] ? [upper.y + upper.h / 2 + length * 0.12, lower.y - lower.h / 2 - length * 0.12] : [clear, clear + length * 0.95],
    kerb: document.documentElement.clientWidth - parseFloat(getComputedStyle(section).getPropertyValue('--kerb')),
  };
}

export interface RoadState {
  /** 0 is the opening view, 1 is straight above. */
  lift: number;
  /** Kart position on the page, in pixels, and its direction in radians. */
  x: number;
  y: number;
  heading: number;
  /** Front wheel angle. */
  steer: number;
}

export function driveAlong(plan: RoadPlan, scroll: number): RoadState {
  const view = innerHeight;
  const middle = scroll + view / 2;
  const lift = smooth(plan.top - view * 0.96, plan.top - view * 0.12, scroll);
  const { first, second, change, scale } = plan;
  // One column: the kart parks in its box above the text and leaves with the page.
  // Once both texts have been read it comes back in from the left, on its way to the garage.
  if (!second && middle < change[0]) return { lift, x: first.x, y: Math.min(middle, first.y), heading: 0, steer: 0 };

  const start = second ? first.x : -scale * 1.2;
  const end = second ?? { x: first.x, y: change[1] };
  const lane = (y: number) => start + (end.x - start) * smooth(change[0], change[1], y);
  // Two columns: it stays level with the reader, changes lanes between the texts, then pulls away.
  const away = Math.max(0, middle - end.y - view * 0.06) / (view * 0.5);
  const y = middle + away * away * view * 0.9;
  const slope = (at: number) => (lane(at + 1) - lane(at - 1)) / 2;
  const ahead = (0.9 * scale);
  const heading = Math.atan(slope(y));
  return { lift, x: lane(y), y, heading, steer: Math.max(-0.5, Math.min(0.5, (Math.atan(slope(y + ahead * 0.5)) - heading) * 1.4)) };
}
