/** @central The painted pink trees as bodies, in the ruins and in the court of the temple: the very bark that is drawn, with its roots and boughs, felt in the tree's own frame. So one body serves the tree while its ruin rises and sinks and while it grows, and it is gone when the tree lets somebody through. A tree can be touched from the moment its picture is raised; `hearing` listens to the thread that raises it. `postAt` is for whoever asks only for a height, where a trunk is a post and a root a step; `topOver` is for whoever walks there, with the way under a bough free. */
import { distanceBetween, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { ballOf, createFooting, createNearMesh, type FeltMesh, type Footing, isWithin, type LayeredBody, metAlong, type NearMesh, together } from '../../mappings/collision/index.ts';
import { frameOfTree, fromTreeFloor, onTreeFloor, type RevealingTree } from '../../world/revealing-tree.ts';
import { SANCTUARY } from '../../world/sanctuary-plan.ts';
import { fromSanctuary, type Standing, thresholdHeight, toSanctuary } from '../../world/sanctuary-site.ts';
import type { Raise, RaiseAsk, RaisedName } from '../raised.ts';

export const PAINTED_FLESH = { bends: 0.96, postTall: 3, sunk: 1 } as const;

export interface LoneTree {
  readonly tree: RevealingTree;
  readonly seed: number;
}

export interface PaintedTrees {
  readonly ruins: () => readonly Standing[];
  readonly lone: () => LoneTree | undefined;
}

export interface PaintedFlesh extends Footing {
  readonly hearing: (raise: Raise) => Raise;
  readonly isUnder: (direction: Vec3) => boolean;
  readonly postAt: (direction: Vec3) => number;
  readonly holds: (at: Vec3) => boolean;
  readonly freeAt: (at: Vec3, within: number) => number;
  readonly asked: () => number;
}

type Shape = object | number;

interface Bark {
  readonly felt: FeltMesh;
  readonly near: NearMesh;
}

interface Stance {
  readonly shape: Shape;
  readonly foot: number;
  readonly size: number;
  readonly back: (at: Vec3) => Vec3;
  readonly forth: (grown: Vec3) => Vec3;
}

interface Stood extends Bark, Stance {
  readonly body: LayeredBody;
}

const same = (at: Vec3): Vec3 => at;
const shapeOf = (ask: RaiseAsk): Shape | undefined => (ask.raises === 'sanctuary' ? ask.plan : ask.raises === 'loneTree' ? ask.seed : undefined);

function inRuin({ sanctuary, lift, trunk: size }: Standing): Stance {
  const foot = thresholdHeight(sanctuary);
  return {
    shape: sanctuary.plan, foot, size,
    back: (at) => {
      const [x, y, z] = toSanctuary(sanctuary, at);
      return [x / size, foot + (y - lift - foot) / size, z / size];
    },
    forth: ([x, y, z]) => fromSanctuary(sanctuary, [x * size, foot + (y - foot) * size + lift, z * size]),
  };
}

function onItsFloor({ tree, seed }: LoneTree): Stance {
  const frame = frameOfTree(tree);
  return { shape: seed, foot: 0, size: 1, back: (at) => onTreeFloor(frame, at), forth: (grown) => fromTreeFloor(frame, grown) };
}

function bodyOf({ felt, near }: Bark, { size, back, forth }: Stance): LayeredBody {
  const { middle, reach } = ballOf(felt);
  const shrinks = size * PAINTED_FLESH.bends;
  return {
    middle: forth(middle),
    reach: (reach * size) / PAINTED_FLESH.bends,
    outside: (at, within) => near.outside(back(at), within / shrinks) * shrinks,
    meets: (from, way, farthest) => {
      const start = back(from);
      const whole = sub(back([from[0] + way[0] * farthest, from[1] + way[1] * farthest, from[2] + way[2] * farthest]), start);
      const grown = length(whole);
      const met = near.meets(start, scale(whole, 1 / grown), grown);
      return met === undefined ? undefined : (met / grown) * farthest;
    },
  };
}

const isOver = ({ middle, reach }: LayeredBody, direction: Vec3): boolean => distanceBetween(middle, scale(normalize(direction), length(middle))) < reach;

function postOf({ felt, near, back, forth, foot }: Stood, direction: Vec3): number | undefined {
  const { postTall, sunk } = PAINTED_FLESH;
  const [x, , z] = back(direction);
  const top: Vec3 = [x, foot + postTall, z];
  if (isWithin(near, top)) return length(forth(top));
  const share = metAlong(felt, { from: top, to: [x, foot - sunk, z] }, { triangles: 0 });
  return share === undefined ? undefined : length(forth([x, foot + postTall - share * (postTall + sunk), z]));
}

const NOWHERE = together([]);

export function createPaintedFlesh({ ruins, lone }: PaintedTrees): PaintedFlesh {
  const barks = new Map<Shape, Bark>();
  const tally = { triangles: 0 };
  let seen: { readonly ruins: readonly Standing[]; readonly tree: RevealingTree | undefined; readonly barks: number; readonly stood: readonly Stood[] } | undefined;
  const stoodNow = (): readonly Stood[] => {
    const [standing, alone] = [ruins(), lone()];
    if (seen?.ruins === standing && seen.tree === alone?.tree && seen.barks === barks.size) return seen.stood;
    const risen = standing.filter(({ lift, trunk }) => trunk > 0 && lift > -SANCTUARY.sunk);
    const stood = [...risen.map(inRuin), ...(alone ? [onItsFloor(alone)] : [])].flatMap((stance): Stood[] => {
      const bark = barks.get(stance.shape);
      return bark ? [{ ...bark, ...stance, body: bodyOf(bark, stance) }] : [];
    });
    seen = { ruins: standing, tree: alone?.tree, barks: barks.size, stood };
    return stood;
  };
  const near = (at: Vec3): Stood | undefined => stoodNow().find(({ body: { middle, reach } }) => distanceBetween(middle, at) < reach);
  const treeOver = (direction: Vec3): Stood | undefined => stoodNow().find(({ body }) => isOver(body, direction));
  const bodyAt = (at: Vec3): LayeredBody => near(at)?.body ?? NOWHERE;
  const footing = createFooting(bodyAt);
  let stoodAt: Vec3 = [0, 0, 0];
  return {
    hearing: (raise) => async <Name extends RaisedName>(ask: RaiseAsk<Name>) => {
      const raised = await raise<Name>(ask);
      const shape = shapeOf(ask as RaiseAsk);
      if (shape !== undefined && 'bark' in raised) barks.set(shape, { felt: raised.bark, near: createNearMesh(() => [{ felt: raised.bark, reaches: ballOf(raised.bark), shrinks: 1, back: same, forth: same }], tally) });
      return raised;
    },
    isUnder: (direction) => treeOver(direction) !== undefined,
    postAt: (direction) => {
      const tree = treeOver(direction);
      return (tree && postOf(tree, direction)) ?? -Infinity;
    },
    holds: (at) => isWithin(bodyAt(at), at),
    freeAt: (at, within) => stoodNow().reduce((least, { body }) => {
      const beyond = distanceBetween(body.middle, at) - body.reach;
      return Math.min(least, beyond >= least ? least : beyond > 0 ? beyond : body.outside(at, least));
    }, within),
    topOver: (floor, standing) => {
      const tree = distanceBetween(standing, stoodAt) > 0 ? near(standing) : undefined;
      tree?.near.layRound(tree.back(standing));
      stoodAt = standing;
      return footing.topOver(floor, standing);
    },
    asked: () => tally.triangles,
  };
}
