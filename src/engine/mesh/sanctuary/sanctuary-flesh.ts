/** @central The stone of the sanctuaries as hands meet it. Each one is raised beside the running world for the eye, and `heardRaising` keeps the faces of its walls as they go by, so the same stones are felt and nothing is raised twice (laid-flesh.ts). Behind the stones the plan itself says what is solid, high vaults and lintels with it. A sanctuary's own frame bends with the planet and grows a little toward its rim, so a distance is made smaller by as much. */
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { LAID_BODY } from '../../mappings/collision/index.ts';
import { SANCTUARY, type SanctuaryPlan, stoneFills } from '../../world/sanctuary-plan.ts';
import { isNear, outermostOf, SEA_RADIUS, type Standing, toSanctuary } from '../../world/sanctuary-site.ts';
import { createLaidFlesh, shelved, type StoneFlesh } from '../laid-flesh.ts';
import type { Raise, RaiseAsk } from '../raised.ts';
import type { SanctuaryModel } from './model.ts';

export interface SanctuaryFlesh extends StoneFlesh {
  readonly raisedAs: (plan: SanctuaryPlan, model: Pick<SanctuaryModel, 'mesh'>) => void;
}

const stretchOf = (plan: SanctuaryPlan): number => 1 + (outermostOf({ plan }) / SEA_RADIUS) ** 2;

export function createSanctuaryFlesh(standing: () => readonly Standing[]): SanctuaryFlesh {
  const laid = new Map<SanctuaryPlan, StoneFlesh>();
  return {
    raisedAs: (plan, { mesh: { wall } }) => {
      const beside = shelved(wall);
      laid.set(plan, createLaidFlesh((middle, within) => [beside(middle, within)]));
    },
    outside: (at, within) => {
      const here = standing().find(({ sanctuary, lift }) => lift > -SANCTUARY.sunk && isNear(sanctuary, normalize(at)));
      const stones = here && laid.get(here.sanctuary.plan);
      if (!stones) return Infinity;
      const { plan } = here.sanctuary;
      const [x, high, z] = toSanctuary(here.sanctuary, at);
      const local: Vec3 = [x, high - here.lift, z];
      if (stoneFills(plan, Math.hypot(x, z), Math.atan2(z, x), local[1])) return -LAID_BODY.into;
      return stones.outside(local, within) / stretchOf(plan);
    },
  };
}

export const heardRaising = (raise: Raise, { raisedAs }: SanctuaryFlesh): Raise => (ask) => {
  const raised = raise(ask);
  const asked = ask as RaiseAsk;
  if (asked.raises === 'sanctuary') raised.then((model) => raisedAs(asked.plan, model as SanctuaryModel), () => undefined);
  return raised;
};
