/** @central The haze the rift is sunken in: a level layer that fills it from wall to wall and thins out before the rim. It is measured along the level ground, so sight closes soon toward the horizon while the way straight up and straight down stays open. The same reckoning paints the haze and tells which stone it hides, so nothing is drawn that no eye could see. Where nothing is drawn, the haze is reckoned to beyond the farthest stone, never to the shell of the land the eye looks through from above. The fortress that spans the far end keeps a faint outline however far the eye is. */
import { smoothstep } from '../../math/smoothstep.ts';
import { GORGE } from './gorge.ts';
import type { Spot } from './root-plan.ts';

export const RIFT_HAZE = {
  metres: 50,
  clearNear: 48,
  fills: { from: [-157, -125], to: [92, 156] },
  within: { past: [GORGE.half + 40, GORGE.half + 90], ends: 40 },
  uneven: 0.24,
  drifts: { metres: [170, 21, 170], perSecond: [0.7, 0.05, 0.45], looksAt: [0.3, 0.75], reach: 130 },
  light: { share: 0.92, tilts: 0.7, deep: 0.5, fades: [-150, 110], sunlit: 0.012, toward: 0.1, narrow: 5 },
  golden: { forward: 0.62, evenly: 0.45, sunShare: 2.4, lights: [-120, 90], below: 0.35 },
  hidesFrom: 4,
  emptyFrom: 900,
  fortress: { across: [-33, 150, 195], along: [622, 16, 26], most: 2.3 },
} as const;

const { fills, within, metres, clearNear, uneven } = RIFT_HAZE;

const filledTo = (y: number, [from, to]: readonly [number, number]): number => {
  const share = Math.min(1, Math.max(0, (y - from) / (to - from)));
  return (share * share * (to - from)) / 2 + Math.max(y - to, 0);
};

const filledUnder = (y: number): number => filledTo(y, fills.from) - filledTo(y, fills.to);

const shareAt = (y: number, [from, to]: readonly [number, number]): number => Math.min(1, Math.max(0, (y - from) / (to - from)));

const fullness = (y: number): number => shareAt(y, fills.from) - shareAt(y, fills.to);

const LEVEL_WITHIN = 0.5;

export const meanFullness = (low: number, high: number): number => (Math.abs(high - low) < LEVEL_WITHIN ? fullness((low + high) / 2) : (filledUnder(high) - filledUnder(low)) / (high - low));

export const inRift = ([x, , z]: Spot): number => {
  const { near, far } = GORGE.ends;
  return (1 - smoothstep(...within.past, Math.abs(x))) * smoothstep(near[0] - within.ends, near[0], z) * (1 - smoothstep(far[1], far[1] + within.ends, z));
};

const thickOver = (level: number): number => (level * level) / (level + clearNear) / metres;

export const hazeBetween = (eye: Spot, there: Spot): number => {
  const share = Math.max(inRift(eye), inRift(there));
  return share <= 0 ? 0 : thickOver(Math.hypot(there[0] - eye[0], there[2] - eye[2]) * meanFullness(eye[1], there[1]) * share);
};

const besideAxis = (at: number, [middle, full, none]: readonly [number, number, number]): number => 1 - smoothstep(full, none, Math.abs(at - middle));

const byFortress = ([x, , z]: Spot): number => besideAxis(x, RIFT_HAZE.fortress.across) * besideAxis(z, RIFT_HAZE.fortress.along);

const reachesFortress = ([x, , z]: Spot, radius: number): boolean => {
  const { across, along } = RIFT_HAZE.fortress;
  return Math.abs(x - across[0]) < across[2] + radius && Math.abs(z - along[0]) < along[2] + radius;
};

export const hazeOverStone = (eye: Spot, there: Spot): number => {
  const thick = hazeBetween(eye, there);
  return thick + Math.min(RIFT_HAZE.fortress.most - thick, 0) * byFortress(there);
};

export function isHiddenByHaze(eye: Spot, [x, y, z]: Spot, radius: number): boolean {
  if (reachesFortress([x, y, z], radius)) return false;
  const level = Math.max(Math.hypot(x - eye[0], z - eye[2]) - radius, 0);
  const thinnest = Math.min(meanFullness(eye[1], y - radius), meanFullness(eye[1], y + radius));
  return thickOver(level * thinnest * inRift(eye)) * (1 - uneven) > RIFT_HAZE.hidesFrom;
}

export const sunkenIn = (eye: Spot): number => inRift(eye) * fullness(eye[1]);
