/** @central Which cells of a burrow can be seen, and through which doorways. The look starts in the room the eye is in, or outside, and passes on only through openings that are open and inside what is still in view, each opening narrowing the view for all that lies behind it. A room that is not named here is neither made nor drawn. A window is an opening like any other: from outside it shows the room behind it, unless the eye is already deeper in the rock than its glass. */
import { cross, dot, normalize, sub, type Vec3 } from '../../math/vec3.ts';
import type { Plane } from '../../math/frustum.ts';
import { type Block, type BurrowSpot, inBlock } from './block.ts';
import { type Burrow, type Doorway, OUTSIDE } from './burrow.ts';

export const BURROW_SIGHT = { beside: 0.32, deepest: 9, thin: 1e-4 } as const;

export interface BurrowSeen {
  readonly cells: ReadonlySet<string>;
  readonly doorways: ReadonlySet<Doorway>;
}

export type Opened = (doorway: Doorway) => boolean;
export type Look = (eye: BurrowSpot, planes: readonly Plane[], isOpen: Opened) => BurrowSeen;

const heightOver = ([x, y, z, w]: Plane, spot: BurrowSpot): number => x * spot[0] + y * spot[1] + z * spot[2] + w;

function cutBy(corners: readonly BurrowSpot[], plane: Plane): readonly BurrowSpot[] {
  return corners.flatMap((corner, nth): readonly BurrowSpot[] => {
    const next = corners[(nth + 1) % corners.length]!;
    const [here, there] = [heightOver(plane, corner), heightOver(plane, next)];
    const crossing = here / (here - there);
    const met: BurrowSpot = [corner[0] + (next[0] - corner[0]) * crossing, corner[1] + (next[1] - corner[1]) * crossing, corner[2] + (next[2] - corner[2]) * crossing];
    if (here >= 0) return there >= 0 ? [corner] : [corner, met];
    return there >= 0 ? [met] : [];
  });
}

function faceToward({ low, high, through }: Doorway, eye: BurrowSpot): readonly BurrowSpot[] {
  const at = eye[through] < (low[through] + high[through]) / 2 ? low[through] : high[through];
  const [y0, y1] = [low[1], high[1]];
  if (through === 0) return [[at, y0, low[2]], [at, y1, low[2]], [at, y1, high[2]], [at, y0, high[2]]];
  return [[low[0], y0, at], [low[0], y1, at], [high[0], y1, at], [high[0], y0, at]];
}

function viewThrough(corners: readonly BurrowSpot[], eye: BurrowSpot): readonly Plane[] {
  const middle = corners.reduce<Vec3>((sum, corner) => [sum[0] + corner[0] / corners.length, sum[1] + corner[1] / corners.length, sum[2] + corner[2] / corners.length], [0, 0, 0]);
  return corners.flatMap((corner, nth): readonly Plane[] => {
    const across = cross(sub(corner, eye), sub(corners[(nth + 1) % corners.length]!, eye));
    if (Math.hypot(...across) < BURROW_SIGHT.thin) return [];
    const normal = normalize(across);
    const way = dot(normal, sub(middle, eye)) < 0 ? -1 : 1;
    const [x, y, z] = [normal[0] * way, normal[1] * way, normal[2] * way];
    return [[x, y, z, -(x * eye[0] + y * eye[1] + z * eye[2])]];
  });
}

const isBeside = (doorway: Block, eye: BurrowSpot): boolean => inBlock(doorway, eye, BURROW_SIGHT.beside);

export function sightIn({ cells, doorways }: Burrow): Look {
  const doorwaysOf: ReadonlyMap<string, readonly Doorway[]> = new Map([OUTSIDE, ...cells.map(({ name }) => name)].map((name) => [name, doorways.filter(({ from, to }) => from === name || to === name)]));
  const cellsRound = (eye: BurrowSpot): readonly string[] => {
    const inside = cells.filter((cell) => inBlock(cell, eye)).map(({ name }) => name);
    if (inside.length > 0) return inside;
    const atDoor = doorways.filter((doorway) => inBlock(doorway, eye)).flatMap(({ from, to }) => [from, to]);
    if (atDoor.length > 0) return atDoor;
    const near = cells.filter((cell) => inBlock(cell, eye, BURROW_SIGHT.beside)).map(({ name }) => name);
    return near.length > 0 ? near : [OUTSIDE];
  };
  return (eye, planes, isOpen) => {
    const seen = new Set<string>();
    const passable = new Set<Doorway>();
    const lookFrom = (name: string, view: readonly Plane[], passed: readonly string[]): void => {
      seen.add(name);
      if (passed.length >= BURROW_SIGHT.deepest) return;
      for (const doorway of doorwaysOf.get(name)!) {
        const beyond = doorway.from === name ? doorway.to : doorway.from;
        if (passed.includes(beyond)) continue;
        if (name === OUTSIDE && doorway.closes === 'glass' && eye[doorway.through] > doorway.low[doorway.through]) continue;
        const isNear = isBeside(doorway, eye);
        const left = isNear ? faceToward(doorway, eye) : view.reduce(cutBy, faceToward(doorway, eye));
        if (left.length < 3) continue;
        passable.add(doorway);
        if (isOpen(doorway)) lookFrom(beyond, isNear ? view : viewThrough(left, eye), [...passed, name]);
      }
    };
    for (const name of cellsRound(eye)) lookFrom(name, planes, []);
    return { cells: seen, doorways: passable };
  };
}
