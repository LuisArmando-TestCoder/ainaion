/** @central The engine that grows the giants of the jungle: a plan, a trunk on buttress roots, limbs down to the twigs, a crown of whorled leaves, and the moss, epiphytes and climbers that live on it. `growGiant` grows any plan, on any ground and with a crown finer than its wood where the crown is what one looks at. The same plan is grown in five details, so a tree keeps its shape as one walks up to it. */
import { type GroundUnder, planTree, type GiantKind, type TreePlan } from '../../world/roots/jungle-trees.ts';
import { giantSways } from './giant-sways.ts';
import { createBody, type PlantBody } from './plant-body.ts';
import { dressTree, growCrown } from './tree-dress.ts';
import { coverLimbs, growLimbs } from './tree-limbs.ts';
import { growFoot, isSeenClose, seenAs, type TreeDetail, trunkOf } from './tree-trunk.ts';

export const growJungleTree = (kind: GiantKind, form: number, detail: TreeDetail): PlantBody => growGiant(planTree(kind, form), detail);

export interface GrownWith {
  readonly crown?: TreeDetail;
  readonly groundAt?: GroundUnder;
}

export function growGiant(plan: TreePlan, detail: TreeDetail, { crown = detail, groundAt }: GrownWith = {}): PlantBody {
  const trunk = trunkOf(plan);
  const limbs = growLimbs(plan, trunk);
  const { givesAt, alongOf } = giantSways(limbs, trunk, plan.recipe.forks);
  const body = createBody(givesAt);
  growFoot(body, plan, detail, groundAt);
  coverLimbs(body, limbs, detail, alongOf);
  if (isSeenClose(detail)) body.mould(plan.recipe.skin, seenAs(detail), plan.place);
  growCrown(body, plan, limbs, crown, detail);
  dressTree(body, plan, trunk, limbs, detail);
  return body.packed();
}
