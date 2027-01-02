/** @central The trees of the planet's woods as bodies, by the same limbs that are drawn (`limbsOfModel`), stood up as the shader stands them: turned, widened, and with the crown of an old tree drawn in where its neighbours are. Feet ask the same bodies as hands: `topOver` gives the wood under a person who stands at their own height, so a root or a bough bears them, and a wall where their hips would not fit. Whoever already stands too close is never lifted or held: only going deeper is refused. `growPatiently` grows the models before anyone comes near. What has no wood to hold, a shrub or a stone, keeps its plain post. */
import { mappedPatiently, type Patient } from '../../math/patience.ts';
import { add, cross, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { carried, createFooting, createGathering, isWithin, keptFor, type LayeredBody } from '../../mappings/collision/index.ts';
import { aheadOf, crownDraws, drawnInBack, OLD_TREE, type PlanetWoods, type WoodPlant } from '../../world/woodland/index.ts';
import type { FeltAir } from '../../world/breeze.ts';
import { softerBy } from '../../world/plant-bending.ts';
import { blownWood, carriedByFirst, type Flesh, type PlacedWood, type WoodBodies, woodBodies } from '../forest/tree-flesh.ts';
import { limbsOfModel, modelOf, tallOfWood, WOOD_KINDS, WOOD_MODELS, type WoodKind } from './models.ts';

function grownPlace(tree: WoodPlant, at: Vec3): Vec3 {
  const { foot, up, size, wide, crown } = tree;
  const ahead = aheadOf(tree);
  const away = sub(at, foot);
  const local: Vec3 = [dot(away, ahead) / wide, dot(away, up) / size, dot(away, cross(up, ahead)) / wide];
  return crown ? drawnInBack(crown, local) : local;
}

export function standingTree(tree: WoodPlant, model: LayeredBody): LayeredBody {
  const { foot, up, size, wide, crown } = tree;
  const [x, y, z] = model.middle;
  const drawsIn = crown ? Math.min(1, ...crown.map((metres) => crownDraws(metres / OLD_TREE.crown))) : 1;
  return carried(model, {
    middle: add(foot, scale(up, y * size)),
    reach: Math.max(size, wide) * (model.reach + Math.hypot(x, z)),
    shrinks: Math.min(size, wide) * drawsIn,
    back: (at) => grownPlace(tree, at),
  });
}

interface GrownWood extends WoodBodies {
  readonly tall: number;
}

export const standingOf = (tree: WoodPlant, tall: number): PlacedWood => ({ foot: tree.foot, up: tree.up, ahead: aheadOf(tree), own: tree.own, tall: tall * tree.size, givesBy: tree.size * softerBy(tree.full, tree.own), back: (at) => grownPlace(tree, at), stands: (body) => standingTree(tree, body) });

export const WOOD_FLESH = { grows: ['oldTree', 'golden', 'conifer', 'autumn', 'crimsonOak', 'amberOak'] } as const satisfies { readonly grows: readonly WoodKind[]; readonly [name: string]: unknown };

export interface WoodFlesh extends Flesh {
  readonly topOver: (floor: Vec3, standing: Vec3) => number;
  readonly growPatiently: () => Patient<void>;
}

export function createWoodFlesh(woods: Pick<PlanetWoods, 'treesNear'>, air: FeltAir): WoodFlesh {
  const models = new Map<number, GrownWood>();
  const grownAs = (model: number): GrownWood => {
    const known = models.get(model);
    if (known) return known;
    const limbs = limbsOfModel(model);
    const grown = { ...woodBodies(limbs), tall: tallOfWood(limbs.map(({ line }) => line)) };
    models.set(model, grown);
    return grown;
  };
  const woodOf = (tree: WoodPlant): GrownWood => grownAs(modelOf(tree.kind as WoodKind, tree.own));
  const blownOf = keptFor((tree: WoodPlant) => blownWood(woodOf(tree), standingOf(tree, woodOf(tree).tall), air));
  const treesAt = createGathering(
    woods.treesNear,
    (tree: WoodPlant) => standingTree(tree, woodOf(tree).still),
    { bodyOf: blownOf, moment: air.seconds },
  );

  return {
    holds: (at) => isWithin(treesAt(at), at),
    freeAt: (at, within) => treesAt(at).outside(at, within),
    carries: (at) => carriedByFirst(woods.treesNear(at).map(blownOf))(at),
    topOver: createFooting(treesAt).topOver,
    growPatiently: function* () {
      yield* mappedPatiently(WOOD_FLESH.grows.flatMap((kind) => Array.from({ length: WOOD_MODELS.variants }, (_, variant) => WOOD_KINDS.indexOf(kind) * WOOD_MODELS.variants + variant)), grownAs, 1);
    },
  };
}
