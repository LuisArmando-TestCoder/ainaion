/** @central The wood of the forest as a body: whether a point lies inside the trunk, a root or a strong bough of a standing tree, by the very skin that is seen (layered geometry), so a hand or a foot rests on the swelling and never in it. A tree is carried to where it stands by the rule of the forest shader, turned back: its size, its width and the slope of the ground. Only what is thicker than a hand can close on counts. The wood of a model is grown the first time anyone comes near one of its trees. */
import { cross, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Flesh, fleshOf } from '../../mappings/geometry/index.ts';
import { type Forest, type PlantedTree, TREE_KINDS } from '../../world/forest.ts';
import { liftOn } from '../../world/tree-ground.ts';
import { growWood } from './tree-model.ts';

export const TREE_FLESH = { holdsFrom: 0.07, settles: 3 } as const;

export function inTree({ foot, up, ahead, size, wide, lies }: PlantedTree, at: Vec3): Vec3 {
  const away = sub(at, foot);
  const [x, high, z] = [dot(away, ahead), dot(away, up), dot(away, cross(up, ahead))];
  const level = Array.from({ length: TREE_FLESH.settles }).reduce<number>((y) => high - liftOn(lies, [x, y, z]), high);
  return scale([x / wide, level, z / wide], 1 / size);
}

export function createForestFlesh(forest: Pick<Forest, 'near'>, seed: number): Flesh {
  const models = new Map<string, readonly Flesh[]>();
  const modelOf = ({ kind, variant }: PlantedTree): readonly Flesh[] => {
    const name = `${TREE_KINDS.indexOf(kind)} ${variant}`;
    const known = models.get(name);
    if (known) return known;
    const { trunks, boughs, roots } = growWood(kind, variant, seed);
    const grown = [...trunks, ...roots, ...boughs].filter(({ stout }) => stout > TREE_FLESH.holdsFrom).map((tube) => fleshOf(tube, tube.form));
    models.set(name, grown);
    return grown;
  };
  return (at) => forest.near(at).some((tree) => {
    const spot = inTree(tree, at);
    return modelOf(tree).some((holds) => holds(spot));
  });
}
