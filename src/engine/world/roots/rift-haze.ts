/** @central The haze the rift is sunken in: a level layer that fills it from wall to wall and thins out before the rim. It is measured along the level ground, so sight closes soon toward the horizon while the way straight up and straight down stays open. From within, whatever is far and not steeply overhead sinks as if it stood at the eyes' own height, even what rises out of the haze. The same reckoning paints the haze and tells which stone it hides, so nothing is drawn that no eye could see. Eyes over the rim look into it from outside: there it only veils, never by more than `mostFromAbove`, so the whole rift keeps its shape from any height and closes in only as the eyes sink into it. For sunken eyes near things stay clear, and past a certain reach the haze closes so fast that nothing far keeps a shape. Where nothing is drawn, the haze is reckoned to beyond the farthest stone, never to the shell of the land the eye looks through from above. No other haze of distance lies in it, because that would lie over stone and not over the emptiness, and so cut its shapes out again. */
import { smoothstep } from '../../math/smoothstep.ts';
import { farShareAt } from './far-zone.ts';
import { GORGE } from './gorge.ts';
import { ROOT_SPACE } from './root-space.ts';
import type { Spot } from './root-plan.ts';

export const RIFT_HAZE = {
  metres: 50,
  clearNear: 48,
  closes: 78,
  mostFromAbove: 0.45,
  opensOverhead: [0.5, 1.1],
  fills: { from: [-172, -152], to: [142, 166] },
  within: { past: [GORGE.half + 40, GORGE.half + 90], ends: 40 },
  uneven: 0.24,
  drifts: { metres: [170, 21, 170], perSecond: [0.7, 0.05, 0.45], looksAt: [0.3, 0.75], reach: 130 },
  light: { share: 0.92, hue: [0.91, 0.98, 1.09], tilts: 0.7, deep: 0.5, fades: [-150, 110], sunlit: 0.012, toward: 0.1, narrow: 5 },
  golden: { forward: 0.62, evenly: 0.45, sunShare: 1.7, lights: [-120, 90], below: 0.35 },
  hidesFrom: 6,
  emptyFrom: 900,
} as const;

const { fills, within, metres, clearNear, closes, mostFromAbove, opensOverhead, uneven } = RIFT_HAZE;

const filledTo = (y: number, [from, to]: readonly [number, number]): number => {
  const share = Math.min(1, Math.max(0, (y - from) / (to - from)));
  return (share * share * (to - from)) / 2 + Math.max(y - to, 0);
};

const filledUnder = (y: number): number => filledTo(y, fills.from) - filledTo(y, fills.to);

const shareAt = (y: number, [from, to]: readonly [number, number]): number => Math.min(1, Math.max(0, (y - from) / (to - from)));

const fullness = (y: number): number => shareAt(y, fills.from) - shareAt(y, fills.to);

const LEVEL_WITHIN = 0.5;

export const meanFullness = (low: number, high: number): number => (Math.abs(high - low) < LEVEL_WITHIN ? fullness((low + high) / 2) : (filledUnder(high) - filledUnder(low)) / (high - low));

export const inRift = (spot: Spot): number => {
  const [x, , z] = spot;
  const { near, far } = GORGE.ends;
  return (1 - farShareAt(spot)) * (1 - smoothstep(...within.past, Math.abs(x))) * smoothstep(near[0] - within.ends, near[0], z) * (1 - smoothstep(far[1], far[1] + within.ends, z));
};

const fullnessAhead = (eyeHeight: number, rise: number, level: number): number => fullness(eyeHeight) * (1 - smoothstep(...opensOverhead, rise / Math.max(level, 1)));

const thickOver = (level: number, sunken: number): number => {
  const even = (level * level) / (level + clearNear) / metres;
  const veil = mostFromAbove * (1 - Math.exp(-even / mostFromAbove));
  return veil + (even + (level / closes) ** 4 - veil) * sunken;
};

export const sunkenIn = (eye: Spot): number => inRift(eye) * fullness(eye[1]);

export const hazeBetween = (eye: Spot, there: Spot): number => {
  const share = Math.max(inRift(eye), inRift(there));
  const level = Math.hypot(there[0] - eye[0], there[2] - eye[2]);
  return share <= 0 ? 0 : thickOver(level * Math.max(meanFullness(eye[1], there[1]), fullnessAhead(eye[1], there[1] - eye[1], level)) * share, sunkenIn(eye));
};

export type HidesBall = (middle: Spot, radius: number) => boolean;

export function hiddenByHazeFrom(eye: Spot): HidesBall {
  const share = inRift(eye);
  if (share <= 0) return () => false;
  const sunken = share * fullness(eye[1]);
  return ([x, y, z], radius) => {
    const level = Math.max(Math.hypot(x - eye[0], z - eye[2]) - radius, 0);
    const thinnest = Math.min(meanFullness(eye[1], y - radius), meanFullness(eye[1], y + radius));
    return thickOver(level * Math.max(thinnest, fullnessAhead(eye[1], y + radius - eye[1], level)) * share, sunken) * (1 - uneven) > RIFT_HAZE.hidesFrom;
  };
}

export const isHiddenByHaze = (eye: Spot, middle: Spot, radius: number): boolean => hiddenByHazeFrom(eye)(middle, radius);

export interface Clearing {
  readonly within: readonly [number, number];
  readonly share: number;
  readonly aroundEyes: number;
}

export const NOTHING_CLEARED: Clearing = { within: [0, 1], share: 0, aroundEyes: 0 };

export const clearedOfDistance = (eye: Spot): Clearing => ({ within: [ROOT_SPACE.radius + fills.to[0], ROOT_SPACE.radius + fills.to[1]], share: inRift(eye), aroundEyes: sunkenIn(eye) });
