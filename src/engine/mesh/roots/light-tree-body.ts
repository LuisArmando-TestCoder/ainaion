/** @central The body of the tree of light, grown by the engine of the jungle giants on the bed of its lake. `near` is for eyes under its crown: wood that has grown together, moss, epiphytes and lianas. `afar` keeps the same crown on sparer wood. Both are told from the foot of the tree, and `ball` holds both. */
import { lightTreePlan } from '../../world/roots/light-tree.ts';
import type { UprightBall } from '../measured.ts';
import { lakeBedAt } from './far-garden.ts';
import { type FeltGiant, feltGiant } from './felt-giant.ts';
import { bodyBall } from './jungle-grown.ts';
import { growGiant } from './jungle-trees.ts';
import type { PlantBody } from './plant-body.ts';

export interface LightTreeBody {
  readonly near: PlantBody;
  readonly afar: PlantBody;
  readonly ball: UprightBall;
  readonly felt: FeltGiant;
}

export function growLightTree(): LightTreeBody {
  const [near, afar] = (['whole', 'spare'] as const).map((detail) => growGiant(lightTreePlan, detail, { crown: 'whole', groundAt: lakeBedAt })) as [PlantBody, PlantBody];
  return { near, afar, ball: bodyBall([near, afar]), felt: feltGiant(near, true) };
}
