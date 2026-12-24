/** @central The solid things near a flock, as bare numbers: how far a point is from the nearest of them. Things are capsules, and only those a butterfly could reach are looked at. */
import { normalize, type Vec3 } from '../../math/vec3.ts';

export interface Room {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly fromRadius: number;
  readonly toRadius: number;
}

const FLOATS = 7;

export interface Rooms {
  readonly within: (at: Vec3, metres: number) => readonly number[];
  readonly gap: (room: number, x: number, y: number, z: number) => number;
  readonly wayOut: (at: Vec3, room: number) => Vec3;
}

const SLOPE_STEP = 0.01;

export function roomsOf(rooms: readonly Room[]): Rooms {
  const data = new Float64Array(rooms.length * FLOATS);
  rooms.forEach(({ from, to, fromRadius, toRadius }, index) => data.set([...from, to[0] - from[0], to[1] - from[1], to[2] - from[2], Math.max(fromRadius, toRadius)], index * FLOATS));
  const gap = (room: number, x: number, y: number, z: number): number => {
    const at = room * FLOATS;
    const [px, py, pz] = [x - data[at]!, y - data[at + 1]!, z - data[at + 2]!];
    const [lx, ly, lz] = [data[at + 3]!, data[at + 4]!, data[at + 5]!];
    const size = lx * lx + ly * ly + lz * lz;
    const share = size > 0 ? Math.max(0, Math.min(1, (px * lx + py * ly + pz * lz) / size)) : 0;
    return Math.sqrt((px - lx * share) ** 2 + (py - ly * share) ** 2 + (pz - lz * share) ** 2) - data[at + 6]!;
  };
  const all = rooms.map((_, index) => index);
  const wayOut = ([x, y, z]: Vec3, room: number): Vec3 => {
    const here = gap(room, x, y, z);
    return normalize([gap(room, x + SLOPE_STEP, y, z) - here, gap(room, x, y + SLOPE_STEP, z) - here, gap(room, x, y, z + SLOPE_STEP) - here]);
  };
  return { gap, wayOut, within: ([x, y, z], metres) => all.filter((room) => gap(room, x, y, z) < metres) };
}
