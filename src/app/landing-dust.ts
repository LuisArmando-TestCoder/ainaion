/** @central The dust that a hard landing throws up. It is the same ring that a falling wreck raises, as large as the shock the ground took, in the colour of the ground it came from and as thick as that ground is loose. Ground under water raises none. */
import { landingPuffs, type Puff } from '../engine/life/index.ts';
import type { Vec3 } from '../engine/math/index.ts';
import type { Touchdown } from '../engine/physics/index.ts';
import { dustOf } from '../engine/world/index.ts';

export const LANDING_DUST = {
  size: { least: 0.07, most: 0.62 },
} as const;

export function landingDust(touchdowns: readonly Touchdown[], now: number, earth?: Vec3): readonly Puff[] {
  const { size } = LANDING_DUST;
  return touchdowns.filter(({ isWet }) => !isWet).flatMap(({ at, since, shock, ground }) => {
    const { colour, thick } = dustOf(ground, earth);
    return landingPuffs(at, since, () => colour, now, size.least + (size.most - size.least) * shock).map((puff) => ({ ...puff, strength: puff.strength * thick }));
  });
}
