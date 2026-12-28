/** @central The way each medusa of the caves drifts by itself, worked out from the time alone: a slow round about its home and, in the last cave, the turning of the whole tower once the little giant is a friend. What it does for whoever walks there comes on top (medusa-parting.ts). */
import type { CaveCreature } from './cave-life.ts';
import type { Spot } from './cave-plan.ts';
import { MEDUSA_SWIRL, swirlOf } from './medusa-tower.ts';

export const MEDUSA_DRIFT = { pace: 0.11, bobs: 0.55, roams: 0.7, looksBack: 0.05, looksOn: 0.25 } as const;

export interface Swirling {
  readonly middle: Spot;
  readonly secondsSince: number;
}

export function medusaDriftsAt({ home, roams, pace, phase, swirls }: CaveCreature, seconds: number, { middle, secondsSince }: Swirling): Spot {
  const turn = phase * 2 * Math.PI;
  const t = seconds * pace * MEDUSA_DRIFT.pace + turn * 3;
  const reach = roams * MEDUSA_DRIFT.roams;
  const x = home[0] + (Math.sin(t) + 0.35 * Math.sin(t * 2.7 + turn)) * reach;
  const y = home[1] + MEDUSA_DRIFT.bobs * Math.sin(t * 1.3);
  const z = home[2] + (Math.cos(t * 0.83 + turn) + 0.3 * Math.cos(t * 2.1)) * reach;
  if (!swirls || secondsSince <= 0) return [x, y, z];
  const { turned, share } = swirlOf(secondsSince, home[1] - middle[1]);
  const [fromX, fromZ] = [x - middle[0], z - middle[2]];
  const angle = Math.atan2(fromZ, fromX) + turned * swirls.pace;
  const orbit = Math.hypot(fromX, fromZ);
  return [middle[0] + Math.cos(angle) * orbit, y + Math.sin(2 * angle) * MEDUSA_SWIRL.wave * share, middle[2] + Math.sin(angle) * orbit];
}

export function swirlTrailOf({ home, size, swirls }: CaveCreature, [x, , z]: Spot, { middle, secondsSince }: Swirling): Spot {
  if (!swirls || secondsSince <= 0) return [0, 0, 0];
  const [fromX, fromZ] = [x - middle[0], z - middle[2]];
  const long = (swirlOf(secondsSince, home[1] - middle[1]).share * size * MEDUSA_SWIRL.trails) / Math.max(Math.hypot(fromX, fromZ), 0.1);
  return [fromZ * long, 0, -fromX * long];
}
