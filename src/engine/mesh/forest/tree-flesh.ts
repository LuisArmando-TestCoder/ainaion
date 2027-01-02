/** @central The wood of trees as a body: a hand or a foot rests on the swelling of a trunk, a root or a strong bough and never in it, because the body (layered collision) is made of the very limbs that are drawn. A tree of the meadow is carried to where it stands by the rule of the forest shader, turned back: its size, its width and the slope of the ground. Only what is thicker than a hand can close on counts. The wood of a model is grown the first time anyone comes near one of its trees. */
import { add, cross, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { carried, type Carries, createGathering, isWithin, familyBody, keptFor, type LayeredBody, limbBody, together, yielding, type YieldingBody } from '../../mappings/collision/index.ts';
import { type LimbAsked, nearestAlong, type RingedLine } from '../../mappings/geometry/index.ts';
import { type GivesAlong, mostSwayed, swayedBy } from '../../mappings/swaying/index.ts';
import { BREEZE_STRONGEST, breezeFelt, type FeltAir } from '../../world/breeze.ts';
import { type Forest, KINDS, type PlantedTree, TREE_KINDS } from '../../world/forest.ts';
import { liftOn } from '../../world/tree-ground.ts';
import { closestAsked, growWood } from './tree-model.ts';

export const TREE_FLESH = { holdsFrom: 0.045, settles: 3, leansOver: 1.5 } as const;

export interface Flesh {
  readonly holds: (at: Vec3) => boolean;
  readonly carries: Carries;
  readonly freeAt: (at: Vec3, within: number) => number;
}

export interface FleshyLimb {
  readonly line: RingedLine;
  readonly asked: LimbAsked;
  readonly gives: GivesAlong;
}

export interface YieldingWood {
  readonly body: LayeredBody;
  readonly most: number;
  readonly givesAt: (at: Vec3) => number;
}

export interface WoodBodies {
  readonly still: LayeredBody;
  readonly yielding: readonly YieldingWood[];
}

export interface PlacedWood {
  readonly foot: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly own: number;
  readonly tall: number;
  readonly givesBy: number;
  readonly back: (at: Vec3) => Vec3;
  readonly stands: (body: LayeredBody) => LayeredBody;
}

const isHeld = ({ line }: FleshyLimb): boolean => line.stout > TREE_FLESH.holdsFrom;

export const woodBody = (limbs: readonly FleshyLimb[], children: readonly FleshyLimb[] = []): LayeredBody => familyBody(limbs.filter(isHeld), children);

function yieldingWood({ line, asked, gives }: FleshyLimb): YieldingWood {
  const pieces = line.rings.length - 1;
  const nearest = nearestAlong(line);
  return {
    body: limbBody(line, asked),
    most: gives(1),
    givesAt: (at) => {
      const { piece, share } = nearest(at);
      const [low, high] = [line.rings[piece]!.along / line.metres, line.rings[Math.min(pieces, piece + 1)]!.along / line.metres];
      return gives(low) + (gives(high) - gives(low)) * share;
    },
  };
}

export function woodBodies(limbs: readonly FleshyLimb[]): WoodBodies {
  const held = limbs.filter(isHeld);
  const [still, swaying] = [held.filter(({ gives }) => gives(1) <= 0), held.filter(({ gives }) => gives(1) > 0)];
  return { still: woodBody(still, swaying), yielding: swaying.map(yieldingWood) };
}

export const carriedByFirst = (bodies: readonly YieldingBody[]): Carries => (at) => {
  for (const { carries } of bodies) {
    const place = carries(at);
    if (place) return place;
  }
  return undefined;
};

export function blownWood({ yielding: limbs }: WoodBodies, { foot, up, ahead, own, tall, givesBy, back, stands }: PlacedWood, air: FeltAir): YieldingBody {
  const breeze = breezeFelt({ foot, up, calmly: ahead, tall, own }, air);
  const blown = limbs.map(({ body, most, givesAt }) => {
    const farthest = mostSwayed(most * givesBy, BREEZE_STRONGEST);
    return yielding(stands(body), {
      farthest,
      most: () => (farthest * breeze().strength) / BREEZE_STRONGEST,
      shiftAt: (rest) => swayedBy(sub(rest, foot), givesAt(back(rest)) * givesBy, breeze()),
    });
  });
  return { ...together(blown), carries: carriedByFirst(blown) };
}

export function inTree({ foot, up, ahead, size, wide, lies }: PlantedTree, at: Vec3): Vec3 {
  const away = sub(at, foot);
  const [x, high, z] = [dot(away, ahead), dot(away, up), dot(away, cross(up, ahead))];
  let level = high;
  for (let settled = 0; settled < TREE_FLESH.settles; settled++) level = high - liftOn(lies, [x, level, z]);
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

const standingOf = (tree: PlantedTree): PlacedWood => ({ foot: tree.foot, up: tree.up, ahead: tree.ahead, own: tree.own, tall: KINDS[tree.kind].tall * tree.size, givesBy: tree.size, back: (at) => inTree(tree, at), stands: (body) => standingWood(tree, body) });

export function createForestFlesh(forest: Pick<Forest, 'near'>, seed: number, air: FeltAir): Flesh {
  const models = new Map<string, WoodBodies>();
  const modelOf = ({ kind, variant }: PlantedTree): WoodBodies => {
    const name = `${TREE_KINDS.indexOf(kind)} ${variant}`;
    const known = models.get(name);
    if (known) return known;
    const { trunks, boughs, roots } = growWood(kind, variant, seed);
    const grown = woodBodies([...trunks, ...roots, ...boughs].map((tube) => ({ line: tube, asked: closestAsked(tube), gives: tube.gives })));
    models.set(name, grown);
    return grown;
  };
  const blownOf = keptFor((tree: PlantedTree) => blownWood(modelOf(tree), standingOf(tree), air));
  const treesAt = createGathering(forest.near, (tree) => standingWood(tree, modelOf(tree).still), { bodyOf: blownOf, moment: air.seconds });
  return { holds: (at) => isWithin(treesAt(at), at), freeAt: (at, within) => treesAt(at).outside(at, within), carries: (at) => carriedByFirst(forest.near(at).map(blownOf))(at) };
}
