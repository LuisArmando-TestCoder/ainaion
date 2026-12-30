/** @central Which ground is free: what falls from the sky may only come down where the being can walk or swim to it, on open and fairly level ground or on open water, never on a building, a garden, a sanctuary, a rock or a tree. The world is asked, spot by spot, spreading outward from the being over ground it can cross, so a landing is reachable because the way to it was found first. */
import { add, anyPerpendicular, cross, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { nearestWhere, ringAround } from './places.ts';
import { PLANET } from './terrain-params.ts';

export const LANDING = {
  stepMetres: 4,
  reach: 100,
  steepest: 0.85,
  ringShares: [0.5, 1],
  bearings: 8,
  unevenPerMetre: 0.34,
  scatter: 0.35,
  treeStep: 3,
} as const;

export interface LandingWorld {
  readonly isFree: (direction: Vec3, metres: number) => boolean;
  readonly isOpenWay: (direction: Vec3) => boolean;
  readonly groundRadius: (direction: Vec3) => number;
  readonly seaRadius: number;
  readonly ballRadius?: number;
}

export interface LandingWish {
  readonly room: number;
  readonly metres: readonly [nearest: number, farthest: number];
  readonly apart: number;
  readonly mayFloat: boolean;
}

export interface Landing {
  readonly direction: Vec3;
  readonly radius: number;
  readonly isWater: boolean;
  readonly room: number;
}

interface Reached {
  readonly direction: Vec3;
  readonly metres: number;
  readonly radius: number;
}

const SIDEWAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const metresBetween = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;

export function reachableFrom({ isOpenWay, groundRadius, seaRadius }: LandingWorld, from: Vec3): readonly Reached[] {
  const up = normalize(from);
  const east = anyPerpendicular(up);
  const north = cross(up, east);
  const most = Math.floor(LANDING.reach / LANDING.stepMetres);
  const share = LANDING.stepMetres / PLANET.radius;
  const seen = new Set<number>([0]);
  const found: Reached[] = [{ direction: up, metres: 0, radius: Math.max(seaRadius, groundRadius(up)) }];
  const cells: (readonly [number, number])[] = [[0, 0]];
  for (let index = 0; index < found.length; index++) {
    const [column, row] = cells[index]!;
    for (const [aside, onward] of SIDEWAYS) {
      const [x, y] = [column + aside, row + onward];
      const key = x * 1000 + y;
      if (seen.has(key) || Math.hypot(x, y) > most) continue;
      const direction = normalize(add(up, add(scale(east, x * share), scale(north, y * share))));
      const radius = Math.max(seaRadius, groundRadius(direction));
      if (Math.abs(radius - found[index]!.radius) > LANDING.steepest * LANDING.stepMetres) continue;
      seen.add(key);
      if (!isOpenWay(direction)) continue;
      found.push({ direction, metres: metresBetween(up, direction), radius });
      cells.push([x, y]);
    }
  }
  return found;
}

export function landingAt({ isFree, groundRadius, seaRadius, ballRadius }: LandingWorld, direction: Vec3, room: number, mayFloat: boolean): Landing | null {
  if (!isFree(direction, room)) return null;
  const middle = groundRadius(direction);
  const around = LANDING.ringShares.flatMap((share) => ringAround(direction, room * share, LANDING.bearings, ballRadius)).map(groundRadius);
  const heights = [middle, ...around];
  const [lowest, highest] = [Math.min(...heights), Math.max(...heights)];
  if (highest < seaRadius) return mayFloat ? { direction, radius: seaRadius, isWater: true, room } : null;
  if (lowest < seaRadius || highest - lowest > LANDING.unevenPerMetre * room) return null;
  return { direction, radius: middle, isWater: false, room };
}

export function nearestLanding(world: LandingWorld, from: Vec3, room: number, leastMetres: number): Landing | null {
  const up = normalize(from);
  const direction = nearestWhere(up, (spot) => metresBetween(up, spot) >= leastMetres && landingAt(world, spot, room, false) !== null);
  return direction && landingAt(world, direction, room, false);
}

export function landingsNear(world: LandingWorld, from: Vec3, wishes: readonly LandingWish[], chance: () => number): readonly Landing[] | null {
  const reachable = reachableFrom(world, from).map((spot) => ({ ...spot, luck: chance() }));
  const taken: { readonly landing: Landing; readonly apart: number }[] = [];
  for (const { room, metres: [nearest, farthest], apart, mayFloat } of wishes) {
    const crowding = (direction: Vec3): number => taken.reduce((least, { landing }) => Math.min(least, metresBetween(landing.direction, direction)), farthest);
    const spots = reachable
      .filter(({ metres }) => metres >= nearest && metres <= farthest)
      .map((spot) => ({ ...spot, alone: crowding(spot.direction) }))
      .filter(({ alone }) => alone >= apart)
      .sort((a, b) => b.alone * (1 - LANDING.scatter * b.luck) - a.alone * (1 - LANDING.scatter * a.luck));
    let landing: Landing | null = null;
    for (const { direction } of spots) {
      landing = landingAt(world, direction, room, mayFloat);
      if (landing) break;
    }
    if (!landing) return null;
    taken.push({ landing, apart });
  }
  return taken.map(({ landing }) => landing);
}

export const landingPoint = ({ direction, radius }: Landing): Vec3 => scale(direction, radius);

export function groundNormal(groundRadius: (direction: Vec3) => number, direction: Vec3, metres: number, ballRadius: number = PLANET.radius): Vec3 {
  const [east, north] = [anyPerpendicular(direction), cross(direction, anyPerpendicular(direction))];
  const at = (axis: Vec3, side: number): Vec3 => {
    const there = normalize(add(direction, scale(axis, (side * metres) / ballRadius)));
    return scale(there, groundRadius(there));
  };
  const along = (axis: Vec3): Vec3 => add(at(axis, 1), scale(at(axis, -1), -1));
  const normal = cross(along(east), along(north));
  return length(normal) > 0 ? normalize(normal) : direction;
}

export type NearbyTree = (direction: Vec3) => { readonly up: Vec3; readonly collar: number } | undefined;

export function clearOfTrees(treeAt: NearbyTree, direction: Vec3, metres: number): boolean {
  const spots = [direction, ...Array.from({ length: Math.ceil(metres / LANDING.treeStep) }, (_, ring) => ringAround(direction, (ring + 1) * LANDING.treeStep, LANDING.bearings + ring * LANDING.bearings)).flat()];
  return spots.every((spot) => {
    const tree = treeAt(spot);
    return !tree || metresBetween(tree.up, direction) > metres + tree.collar;
  });
}
