/** @central The stone of the sanctuaries as hands meet it. They are felt as they are laid for the eye (felt-walls.ts). Behind the stones the plan itself says what is solid, high vaults and lintels with it. A sanctuary's own frame bends with the planet and grows a little toward its rim, so a distance is made smaller by as much. */
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { SANCTUARY, type SanctuaryPlan, stoneFills } from '../../world/sanctuary-plan.ts';
import { isNear, outermostOf, SEA_RADIUS, type Standing, toSanctuary } from '../../world/sanctuary-site.ts';
import type { FeltWalls, StoneFlesh } from '../felt-walls.ts';
import { LAID_FELT } from '../laid-felt.ts';

const stretchOf = (plan: SanctuaryPlan): number => 1 + (outermostOf({ plan }) / SEA_RADIUS) ** 2;

export function createSanctuaryFlesh(standing: () => readonly Standing[], walls: Pick<FeltWalls, 'of'>): StoneFlesh {
  return {
    outside: (at, within) => {
      const here = standing().find(({ sanctuary, lift }) => lift > -SANCTUARY.sunk && isNear(sanctuary, normalize(at)));
      const stones = here && walls.of(here.sanctuary);
      if (!stones) return Infinity;
      const { plan } = here.sanctuary;
      const [x, high, z] = toSanctuary(here.sanctuary, at);
      const local: Vec3 = [x, high - here.lift, z];
      if (stoneFills(plan, Math.hypot(x, z), Math.atan2(z, x), local[1])) return -LAID_FELT.into;
      return stones.outside(local, within) / stretchOf(plan);
    },
  };
}
