/** @central What one butterfly sees of the flock around it: which way the others fly, where their middle is, and which way leads out of the crowd. Like a starling, a butterfly minds only a few of its neighbours, and starts looking from another one each time, so a dense flock costs no more than a loose one. This is the dearest loop of the flock, so it runs over bare numbers. */
import type { Vec3 } from '../../math/vec3.ts';
import { BUTTERFLY_FLOCK } from './plan.ts';

export interface Flockmates {
  readonly seen: number;
  readonly heading: Vec3;
  readonly middle: Vec3;
  readonly apart: Vec3;
}

const ALONE: Flockmates = { seen: 0, heading: [0, 0, 0], middle: [0, 0, 0], apart: [0, 0, 0] };

export function flockmatesOf(index: number, startsAt: number, places: Float64Array, speeds: Float64Array, isFlying: Uint8Array): Flockmates {
  const [x, y, z] = [places[index * 3]!, places[index * 3 + 1]!, places[index * 3 + 2]!];
  const near = BUTTERFLY_FLOCK.seesWithin ** 2;
  const crowded = BUTTERFLY_FLOCK.keepsApart ** 2;
  let seen = 0;
  let [headX, headY, headZ, midX, midY, midZ, outX, outY, outZ] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const count = isFlying.length;
  for (let looked = 0, other = startsAt % count; looked < count && seen < BUTTERFLY_FLOCK.minds; looked++, other = other + 1 === count ? 0 : other + 1) {
    const at = other * 3;
    const dx = places[at]! - x;
    if (dx > BUTTERFLY_FLOCK.seesWithin || dx < -BUTTERFLY_FLOCK.seesWithin) continue;
    const dy = places[at + 1]! - y;
    const dz = places[at + 2]! - z;
    const away = dx * dx + dy * dy + dz * dz;
    if (away > near || other === index || isFlying[other] === 0) continue;
    seen += 1;
    headX += speeds[at]!;
    headY += speeds[at + 1]!;
    headZ += speeds[at + 2]!;
    midX += dx;
    midY += dy;
    midZ += dz;
    if (away > crowded || away === 0) continue;
    outX -= dx / away;
    outY -= dy / away;
    outZ -= dz / away;
  }
  if (seen === 0) return ALONE;
  return { seen, heading: [headX, headY, headZ], middle: [midX / seen, midY / seen, midZ / seen], apart: [outX, outY, outZ] };
}
