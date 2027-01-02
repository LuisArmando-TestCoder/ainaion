/** @central The lanterns that lead to the hotels: from the way in, along the great way to where the path of a hotel turns off, and up that path to its door. Every lantern stands at the edge of what is walked on, on the stone as it really lies there, and none stands where the stone leaves no room for it. A hotel that moves takes its lanterns with it. */
import { HOTEL } from '../hotel/hotel-measures.ts';
import { HOTEL_PLANS } from '../hotel/hotel-plan.ts';
import { apart, type Spot, type Thread, topOf } from '../nets/thread.ts';
import type { StandingLamp } from '../near-lamps.ts';
import { type FarSparks, SPARK_FLOATS, SPARK_KINDS } from './far-sparks.ts';
import { HOTEL_WAYS } from './rift-nets.ts';
import type { RootPlan } from './root-plan.ts';

export const LIT_WAYS = {
  every: { path: 11, way: 22 },
  starts: 9,
  beside: 0.8,
  lamp: { up: 2.05, halo: 0.34 },
  door: { halo: 0.62 },
  power: 8,
  ground: { over: 3, under: 1.5, step: 0.25, halvings: 4 },
  room: 3,
  apart: 6,
  girth: 0.14,
} as const;

export type Stone = (x: number, y: number, z: number) => number;

const L = LIT_WAYS;

export function footOn(stone: Stone, [x, top, z]: Spot): Spot | undefined {
  const { over, under, step, halvings } = L.ground;
  if (stone(x, top + over, z) > 0) return undefined;
  let [open, shut] = [top + over, top + over - step];
  while (stone(x, shut, z) <= 0) {
    if (shut < top - under) return undefined;
    [open, shut] = [shut, shut - step];
  }
  for (let halving = 0; halving < halvings; halving++) {
    const middle = (open + shut) / 2;
    if (stone(x, middle, z) > 0) shut = middle;
    else open = middle;
  }
  return stone(x, shut + L.room, z) > 0 ? undefined : [x, shut, z];
}

export interface Rhythm {
  readonly every: number;
  readonly starts: number;
  readonly beside: number;
}

export function edgesOf({ points, lawn }: Thread, { every, starts, beside }: Rhythm): readonly Spot[] {
  const edges: Spot[] = [];
  let [metres, side] = [every - starts, 1];
  points.slice(1).forEach((point, index) => {
    const before = points[index]!;
    metres += apart(before.at, point.at);
    if (metres < every) return;
    metres = 0;
    side = -side;
    const [ahead, inward] = [point.at[0] - before.at[0], point.at[2] - before.at[2]];
    const out = (side * point.girth * beside) / Math.hypot(ahead, inward);
    edges.push([point.at[0] - inward * out, topOf(point, lawn), point.at[2] + ahead * out]);
  });
  return edges;
}

function untilPath(way: Thread, path: Thread): Thread {
  const from = path.points[0]!.at;
  const metres = way.points.map(({ at }) => Math.hypot(at[0] - from[0], at[2] - from[2]));
  return { ...way, points: way.points.slice(0, metres.indexOf(Math.min(...metres)) + 1) };
}

export function lanternsOn(plan: RootPlan, stone: Stone): readonly Spot[] {
  const edges = HOTEL_PLANS.flatMap(({ name }, nth) => {
    const path = plan.toHotels[nth]!;
    return [...edgesOf(path, { every: L.every.path, starts: L.every.path, beside: L.beside }), ...edgesOf(untilPath(plan[HOTEL_WAYS[name].leaves], path), { every: L.every.way, starts: L.starts, beside: L.beside })];
  });
  return edges.map((edge) => footOn(stone, edge)).filter((foot) => foot !== undefined).reduce<readonly Spot[]>((stood, foot) => (stood.some((other) => apart(other, foot) < L.apart) ? stood : [...stood, foot]), []);
}

export interface WayLamp {
  readonly at: Spot;
  readonly halo: number;
  readonly kind: (typeof SPARK_KINDS)['lamp' | 'bloom'];
}

const DOOR_LAMPS: readonly WayLamp[] = HOTEL_PLANS.flatMap(({ inRift }) => {
  const { out, up, aside } = HOTEL.porch.lanterns;
  return [-1, 1].map((side) => ({ at: inRift([-out, up, side * aside]), halo: L.door.halo, kind: SPARK_KINDS.lamp }));
});

export const lampsOf = (lanterns: readonly Spot[]): readonly WayLamp[] => [...lanterns.map(([x, y, z]) => ({ at: [x, y + L.lamp.up, z] as const, halo: L.lamp.halo, kind: SPARK_KINDS.lamp })), ...DOOR_LAMPS];
export const lanternPosts = (lanterns: readonly Spot[]): readonly (readonly number[])[] => lanterns.map((foot) => [...foot, L.girth]);

export const lampsAmong = ({ rows }: FarSparks): readonly StandingLamp[] =>
  Array.from({ length: rows.length / SPARK_FLOATS }, (_, nth) => rows.subarray(nth * SPARK_FLOATS, (nth + 1) * SPARK_FLOATS))
    .filter(({ 4: kind }) => kind === SPARK_KINDS.lamp)
    .map(([x, y, z, halo]) => ({ at: [x!, y!, z!], power: L.power * halo! }));
