/** @central The trees of the planet's woods as bodies, by the same limbs that are drawn (`limbsOfModel`), stood up as the shader stands them: turned, widened, and with the crown of an old tree drawn in where its neighbours are. Feet ask the same bodies as hands: `topOver` gives the wood under a person who stands at their own height, so a root or a bough bears them, and a wall where their hips would not fit. Whoever already stands too close is never lifted or held: only going deeper is refused. `growPatiently` grows the models before anyone comes near. What has no wood to hold, a shrub or a stone, keeps its plain post. */
import { mappedPatiently, type Patient } from '../../math/patience.ts';
import { add, cross, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { carried, createFooting, createGathering, isWithin, type LayeredBody } from '../../mappings/collision/index.ts';
import { aheadOf, crownDraws, drawnInBack, OLD_TREE, type PlanetWoods, type WoodPlant } from '../../world/woodland/index.ts';
import { type Flesh, woodBody } from '../forest/tree-flesh.ts';
import { limbsOfModel, modelOf, WOOD_KINDS, WOOD_MODELS, type WoodKind } from './models.ts';

export function standingTree(tree: WoodPlant, model: LayeredBody): LayeredBody {
  const { foot, up, size, wide, crown } = tree;
  const ahead = aheadOf(tree);
  const aside = cross(up, ahead);
  const [x, y, z] = model.middle;
  const drawsIn = crown ? Math.min(1, ...crown.map((metres) => crownDraws(metres / OLD_TREE.crown))) : 1;
  return carried(model, {
    middle: add(foot, scale(up, y * size)),
    reach: Math.max(size, wide) * (model.reach + Math.hypot(x, z)),
    shrinks: Math.min(size, wide) * drawsIn,
    back: (at) => {
      const away = sub(at, foot);
      const local: Vec3 = [dot(away, ahead) / wide, dot(away, up) / size, dot(away, aside) / wide];
      return crown ? drawnInBack(crown, local) : local;
    },
  });
}

export const WOOD_FLESH = { grows: ['oldTree', 'golden', 'conifer', 'autumn', 'crimsonOak', 'amberOak'] } as const satisfies { readonly grows: readonly WoodKind[]; readonly [name: string]: unknown };

export interface WoodFlesh {
  readonly holds: Flesh;
  readonly topOver: (floor: Vec3, standing: Vec3) => number;
  readonly growPatiently: () => Patient<void>;
}

export function createWoodFlesh(woods: Pick<PlanetWoods, 'treesNear'>): WoodFlesh {
  const models = new Map<number, LayeredBody>();
  const grownAs = (model: number): LayeredBody => {
    const known = models.get(model) ?? woodBody(limbsOfModel(model));
    models.set(model, known);
    return known;
  };
  const treesAt = createGathering(woods.treesNear, (tree: WoodPlant) => standingTree(tree, grownAs(modelOf(tree.kind as WoodKind, tree.own))));

  return {
    holds: (at) => isWithin(treesAt(at), at),
    topOver: createFooting(treesAt).topOver,
    growPatiently: function* () {
      yield* mappedPatiently(WOOD_FLESH.grows.flatMap((kind) => Array.from({ length: WOOD_MODELS.variants }, (_, variant) => WOOD_KINDS.indexOf(kind) * WOOD_MODELS.variants + variant)), grownAs, 1);
    },
  };
}
