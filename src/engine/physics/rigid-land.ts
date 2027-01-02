/** @central How a rigid body feels the land of this world. A `Ground` answers with one height for each direction, or, where storeys of stone lie over one another, says what is solid; both become a `Land` of the core here, once, for everything that falls. Ground far above the point that asks is a wall and pushes sideways, as for a walker; an edge too steep to be a slope counts as level, so nothing is thrown off the rim of a floor. Every point asks for the place it is about to reach, and asks from the height it is at, so even what falls fast finds the floor before it is through. */
import { add, anyPerpendicular, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { FloorAt } from './entering.ts';
import { type Land, type Met, NO_LAND } from './rigid/index.ts';
import { createFeel, type Solid } from './surface.ts';

export const RIGID_LAND = { wallFrom: 0.4, probe: 0.12, steepest: 2.5, halvings: 6, insideWall: 0.05, looksRound: 0.12, thinnest: 0.1 } as const;

function firstShut(isShut: (at: Vec3) => boolean, from: Vec3, moves: Vec3): Vec3 {
  const strides = Math.ceil(length(moves) / RIGID_LAND.thinnest);
  for (let stride = 1; stride < strides; stride++) {
    const at = add(from, scale(moves, stride / strides));
    if (isShut(at)) return at;
  }
  return add(from, moves);
}

function slopeAlong(floorAt: FloorAt, at: Vec3, floor: number, way: Vec3): number {
  const slope = (floorAt(add(at, scale(way, RIGID_LAND.probe))) - floor) / RIGID_LAND.probe;
  return Math.abs(slope) > RIGID_LAND.steepest ? 0 : slope;
}

function facingOf(floorAt: FloorAt, at: Vec3, floor: number, up: Vec3): Vec3 {
  const east = anyPerpendicular(up);
  const north = cross(up, east);
  return normalize(sub(up, add(scale(east, slopeAlong(floorAt, at, floor, east)), scale(north, slopeAlong(floorAt, at, floor, north)))));
}

function metWall(floorAt: FloorAt, middle: Vec3, point: Vec3, target: Vec3, up: Vec3): Met {
  const back = tangentPart(sub(middle, target), up);
  const normal = length(back) > 1e-3 ? normalize(back) : up;
  const isShut = (at: Vec3): boolean => floorAt(at) > length(at);
  if (isShut(middle)) return { gap: -RIGID_LAND.insideWall, normal };
  let [open, shut] = [0, 1];
  for (let halving = 0; halving < RIGID_LAND.halvings; halving++) {
    const share = (open + shut) / 2;
    if (isShut(mix(middle, target, share))) shut = share;
    else open = share;
  }
  return { gap: dot(sub(point, mix(middle, target, open)), normal), normal };
}

export function landOfFloor(floorAt: FloorAt): Land {
  return {
    isFar: (middle, moves, reach) => {
      const clear = RIGID_LAND.steepest * reach + length(moves);
      if (length(middle) - floorAt(middle) < clear) return false;
      const ahead = firstShut((at) => floorAt(at) > length(at), middle, add(moves, scale(normalize(moves), reach)));
      return length(ahead) > floorAt(ahead);
    },
    meets: (middle, point, moves, within) => {
      const target = firstShut((at) => floorAt(at) > length(at), point, moves);
      const [up, height] = [normalize(target), length(point)];
      const from = scale(up, Math.max(height, length(target)));
      const floor = floorAt(from);
      if (length(target) - floor > within) return null;
      if (floor - height > RIGID_LAND.wallFrom) return metWall(floorAt, middle, point, target, up);
      const normal = facingOf(floorAt, from, floor, up);
      return { gap: dot(sub(point, scale(up, floor)), normal), normal };
    },
  };
}

const ROUND_ABOUT: readonly Vec3[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z]))).filter((way) => length(way) > 0).map(normalize);

function openSide(isSolid: Solid, at: Vec3): Vec3 | null {
  isSolid.freeAt?.(at, RIGID_LAND.looksRound);
  const shut = ROUND_ABOUT.filter((way) => isSolid(add(at, scale(way, RIGID_LAND.looksRound))));
  if (shut.length === 0) return null;
  return normalize(scale(shut.reduce<Vec3>(add, [0, 0, 0]), -1));
}

export function landOfSolid(isSolid: Solid): Land {
  const feel = createFeel(isSolid);
  return {
    isFar: () => false,
    sees: RIGID_LAND.looksRound,
    meets: (middle, point, moves, within) => {
      const target = firstShut(isSolid, point, moves);
      const open = openSide(isSolid, target);
      if (!open) return null;
      const outside = length(open) > 0 && dot(open, sub(middle, target)) > 0 ? open : normalize(sub(middle, target));
      const back = RIGID_LAND.looksRound + length(moves);
      const surface = feel(add(target, scale(outside, back)), scale(outside, -1), 2 * back) ?? feel(middle, normalize(sub(target, middle)), distanceBetween(middle, target) + within);
      if (!surface) return null;
      return { gap: dot(sub(point, surface.at), surface.normal), normal: surface.normal };
    },
  };
}

export interface ShiftingLand {
  readonly land: Land;
  readonly follow: (land: Land) => void;
}

export function createShiftingLand(): ShiftingLand {
  let now = NO_LAND;
  return {
    land: {
      get sees() {
        return now.sees;
      },
      isFar: (...asked) => now.isFar(...asked), meets: (...asked) => now.meets(...asked) },
    follow: (land) => (now = land),
  };
}
