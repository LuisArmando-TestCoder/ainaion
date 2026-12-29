/** @central The dust that a hard landing throws up. It is the same ring that a falling wreck raises, as large as the shock the ground took, and as thick as the ground is loose. */
import { landingPuffs, type Puff } from '../engine/life/index.ts';
import type { Touchdown } from '../engine/physics/index.ts';
import type { GroundKind } from '../engine/world/index.ts';

export const LANDING_DUST = {
  size: { least: 0.07, most: 0.62 },
  looseness: { sand: 1, snow: 0.9, gravel: 0.65, grass: 0.45, rock: 0.35, wood: 0.15 } satisfies Record<GroundKind, number>,
} as const;

export function landingDust(touchdowns: readonly Touchdown[], now: number): readonly Puff[] {
  const { size, looseness } = LANDING_DUST;
  return touchdowns.flatMap(({ at, since, shock, ground }) => landingPuffs(at, since, false, now, size.least + (size.most - size.least) * shock).map((puff) => ({ ...puff, strength: puff.strength * looseness[ground] })));
}
