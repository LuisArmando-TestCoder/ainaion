/** @central The trees of the planet's woods as bodies, by the same limbs that are drawn (`limbsOfModel`), stood up as the shader stands them: turned, widened, and with the crown of an old tree drawn in where its neighbours are. Feet ask the same bodies as hands: `topOver` gives the wood under a person who stands at their own height, so a root or a bough bears them, and a wall where their hips would not fit. Whoever already stands too close is never lifted or held: only going deeper is refused. `growPatiently` grows the models before anyone comes near. What has no wood to hold, a shrub or a stone, keeps its plain post. */
import { mappedPatiently, type Patient } from '../../math/patience.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Attention, carried, createGathering, isWithin, type LayeredBody, metTowards } from '../../mappings/collision/index.ts';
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

export const WOOD_FOOTING = { hips: 0.7, stepsOnto: 0.35, underfoot: 0.25, looksDown: 0.9, marksEvery: 0.1, wall: 9, grows: ['oldTree', 'golden', 'conifer', 'autumn', 'crimsonOak', 'amberOak'] } as const satisfies { readonly grows: readonly WoodKind[]; readonly [name: string]: unknown };

export interface WoodFlesh {
  readonly holds: Flesh;
  readonly topOver: (floor: Vec3, standing: Vec3) => number;
  readonly growPatiently: () => Patient<void>;
}

export function createWoodFlesh(woods: Pick<PlanetWoods, 'treesNear'>, attention?: Attention): WoodFlesh {
  const { hips, stepsOnto, underfoot, looksDown, marksEvery, wall } = WOOD_FOOTING;
  const models = new Map<number, LayeredBody>();
  const grownAs = (model: number): LayeredBody => {
    const known = models.get(model) ?? woodBody(limbsOfModel(model));
    models.set(model, known);
    return known;
  };
  const treesAt = createGathering(woods.treesNear, (tree: WoodPlant) => standingTree(tree, grownAs(modelOf(tree.kind as WoodKind, tree.own))));

  const roomOver = (wood: LayeredBody, feet: Vec3): number => Math.min(...[stepsOnto, hips].map((metres) => wood.outside(scale(feet, 1 + metres / length(feet)))));

  let stoodLast: { readonly wood: LayeredBody; readonly at: Vec3; readonly room: number } | undefined;
  const roomWhereStood = (wood: LayeredBody, at: Vec3): number => {
    if (stoodLast?.wood !== wood || distanceBetween(stoodLast.at, at) > 0) stoodLast = { wood, at, room: roomOver(wood, at) };
    return stoodLast.room;
  };

  const topOver = (floor: Vec3, standing: Vec3): number => {
    const wood = treesAt(floor);
    const up = normalize(floor);
    const level = Math.max(length(floor), length(standing));
    const [from, falls] = [level + stepsOnto, stepsOnto + Math.min(looksDown, level - length(floor))];
    const free = wood.outside(scale(up, from), 0, falls);
    if (free >= falls) return -Infinity;
    const feet = scale(up, level);
    const stood = scale(normalize(standing), level);
    const isOwnSpot = distanceBetween(feet, stood) < underfoot;
    if (free <= 0 && isOwnSpot) return level;
    const isWall = !isOwnSpot && (free <= 0 || isWithin(wood, scale(up, level + hips)));
    const stoodRoom = isWall ? roomWhereStood(wood, stood) : 0;
    if (isWall && (stoodRoom >= 0 || roomOver(wood, feet) < stoodRoom)) return level + wall;
    if (free <= 0) return -Infinity;
    const met = metTowards(wood, scale(up, from), scale(up, -1), falls, { every: marksEvery, first: from % marksEvery });
    return met === undefined ? -Infinity : from - met;
  };

  return {
    holds: (at) => isWithin(treesAt(at), at, attention?.fineAt(at)),
    topOver,
    growPatiently: function* () {
      yield* mappedPatiently(WOOD_FOOTING.grows.flatMap((kind) => Array.from({ length: WOOD_MODELS.variants }, (_, variant) => WOOD_KINDS.indexOf(kind) * WOOD_MODELS.variants + variant)), grownAs, 1);
    },
  };
}
