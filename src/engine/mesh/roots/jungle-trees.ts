/** @central The engine that grows the giants of the jungle: a plan, a trunk on buttress roots, limbs down to the twigs, a crown of whorled leaves, and the moss, epiphytes, climbers and lianas that live on it. The same plan is grown in three details, so a tree keeps its shape as one walks up to it. */
import { planTree, type GiantKind } from '../../world/roots/jungle-trees.ts';
import { createBody, type PlantBody } from './plant-body.ts';
import { dressTree, growCrown } from './tree-dress.ts';
import { coverLimbs, growLimbs } from './tree-limbs.ts';
import { growFoot, type TreeDetail, trunkOf } from './tree-trunk.ts';

export function growJungleTree(kind: GiantKind, form: number, detail: TreeDetail): PlantBody {
  const plan = planTree(kind, form);
  const trunk = trunkOf(plan);
  const limbs = growLimbs(plan, trunk);
  const body = createBody();
  growFoot(body, plan, detail);
  coverLimbs(body, limbs, detail);
  growCrown(body, plan, limbs, detail);
  dressTree(body, plan, trunk, limbs, detail);
  return body.packed();
}
