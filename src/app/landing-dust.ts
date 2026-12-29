/** @central The dust that a hard landing throws up. It is the same ring that a falling wreck raises, as large as the shock the ground took, in the colour of the ground it came from and as thick as that ground is loose. */
import { landingPuffs, type Puff } from '../engine/life/index.ts';
import type { Vec3 } from '../engine/math/index.ts';
import type { Touchdown } from '../engine/physics/index.ts';
import { dustColour, type GroundKind } from '../engine/world/index.ts';

export const LANDING_DUST = {
  size: { least: 0.07, most: 0.62 },
  looseness: { sand: 1, snow: 0.9, gravel: 0.65, grass: 0.45, rock: 0.35, wood: 0.15 } satisfies Record<GroundKind, number>,
} as const;

export function landingDust(touchdowns: readonly Touchdown[], now: number, earth?: Vec3): readonly Puff[] {
  const { size, looseness } = LANDING_DUST;
  return touchdowns.flatMap(({ at, since, shock, ground }) => landingPuffs(at, since, () => dustColour(ground, earth), now, size.least + (size.most - size.least) * shock).map((puff) => ({ ...puff, strength: puff.strength * looseness[ground] })));
}
