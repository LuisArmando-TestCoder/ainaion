/** @central The wood of trees as a body: a hand or a foot rests on the swelling of a trunk, a root or a strong bough and never in it, because the body (layered collision) is made of the very limbs that are drawn. A tree of the meadow is carried to where it stands by the rule of the forest shader, turned back: its size, its width and the slope of the ground. Only what is thicker than a hand can close on counts. The wood of a model is grown the first time anyone comes near one of its trees. */
import { add, cross, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Attention, carried, createGathering, isWithin, type LayeredBody, limbBody, together } from '../../mappings/collision/index.ts';
import type { LimbAsked, RingedLine } from '../../mappings/geometry/index.ts';
import type { GivesAlong } from '../../mappings/swaying/index.ts';
import { type Forest, type PlantedTree, TREE_KINDS } from '../../world/forest.ts';
import { liftOn } from '../../world/tree-ground.ts';
import { closestAsked, growWood } from './tree-model.ts';

export const TREE_FLESH = { holdsFrom: 0.045, settles: 3, leansOver: 1.5 } as const;

export type Flesh = (at: Vec3) => boolean;

export interface FleshyLimb {
  readonly line: RingedLine;
  readonly asked: LimbAsked;
  readonly gives: GivesAlong;
}

export const woodBody = (limbs: readonly FleshyLimb[]): LayeredBody => together(limbs.filter(({ line }) => line.stout > TREE_FLESH.holdsFrom).map(({ line, asked }) => limbBody(line, asked)));

export function inTree({ foot, up, ahead, size, wide, lies }: PlantedTree, at: Vec3): Vec3 {
  const away = sub(at, foot);
  const [x, high, z] = [dot(away, ahead), dot(away, up), dot(away, cross(up, ahead))];
  const level = Array.from({ length: TREE_FLESH.settles }).reduce<number>((y) => high - liftOn(lies, [x, y, z]), high);
  return scale([x / wide, level, z / wide], 1 / size);
}

function standingWood(tree: PlantedTree, model: LayeredBody): LayeredBody {
  const { foot, up, size, wide, lies } = tree;
  const [x, y, z] = model.middle;
  const tilts = Math.hypot(...lies) * TREE_FLESH.leansOver;
  const widest = size * Math.max(1, wide);
  return carried(model, {
    middle: add(foot, scale(up, y * size)),
    reach: widest * (model.reach + Math.hypot(x, z)) * (1 + tilts),
    shrinks: (size * Math.min(1, wide)) / (1 + tilts),
    back: (at) => inTree(tree, at),
  });
}

export function createForestFlesh(forest: Pick<Forest, 'near'>, seed: number, attention?: Attention): Flesh {
  const models = new Map<string, LayeredBody>();
  const modelOf = ({ kind, variant }: PlantedTree): LayeredBody => {
    const name = `${TREE_KINDS.indexOf(kind)} ${variant}`;
    const known = models.get(name);
    if (known) return known;
    const { trunks, boughs, roots } = growWood(kind, variant, seed);
    const grown = woodBody([...trunks, ...roots, ...boughs].map((tube) => ({ line: tube, asked: closestAsked(tube), gives: tube.gives })));
    models.set(name, grown);
    return grown;
  };
  const treesAt = createGathering(forest.near, (tree) => standingWood(tree, modelOf(tree)));
  return (at) => isWithin(treesAt(at), at, attention?.fineAt(at));
}
