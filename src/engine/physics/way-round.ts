/** @central The short way on foot round whatever stands between two near places, for somebody who wants to sit, lie down or reach a table. It lays a small grid over the floor, asks whether a body fits at each spot, and walks it with A*; then it pulls the way straight wherever one can go straight. It knows no furniture: `isFree` tells it whether there is floor and room at one spot, and a spot is asked only when the search comes by it, so an open floor costs a handful of questions. `waysFrom` keeps what it learnt about the floor for every goal asked from one place, and it is a patient search, which physics/seeking.ts spreads over steps. */
import { createMinHeap } from '../math/min-heap.ts';
import type { Patient } from '../math/patience.ts';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { solidIn } from './surface.ts';
import type { Ground } from './walker.ts';

export type Flat = readonly [x: number, z: number];
export type IsFree = (at: Flat) => boolean;

export const WAY_ROUND = { cell: 0.17, clear: 0.24, sides: 6, stride: 0.1, loosens: 0.32, farthest: 3.2, levels: 0.24, heights: [0.6, 1.05] } as const;

export type WayBuild = Readonly<Record<'cell' | 'clear' | 'sides' | 'stride' | 'loosens' | 'farthest', number>>;

const apart = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.hypot(ax - bx, az - bz);

export type WayTo = (to: Flat) => Patient<readonly Flat[] | null>;

const SAME_PLACE = 0.001;
const keyOf = ([x, z]: Flat): string => `${Math.round(x / SAME_PLACE)},${Math.round(z / SAME_PLACE)}`;

function rememberedFree(isFree: IsFree): { readonly isFree: IsFree; readonly isKnown: IsFree } {
  const known = new Map<string, boolean>();
  return {
    isKnown: (at) => known.has(keyOf(at)),
    isFree: (at) => {
      const key = keyOf(at);
      const told = known.get(key) ?? isFree(at);
      known.set(key, told);
      return told;
    },
  };
}

export function waysFrom(from: Flat, isFreeAt: IsFree, build: WayBuild = WAY_ROUND): WayTo {
  const { isFree, isKnown } = rememberedFree(isFreeAt);
  return (to) => wayTo(from, to, { isFree, isKnown }, build);
}

function* wayTo(from: Flat, to: Flat, { isFree, isKnown }: ReturnType<typeof rememberedFree>, { cell, clear, sides, stride, loosens, farthest }: WayBuild): Patient<readonly Flat[] | null> {
  const fits = (at: Flat): boolean => {
    const isAtEnd = apart(at, from) < loosens || apart(at, to) < loosens;
    return isFree(at) && (isAtEnd || Array.from({ length: sides }, (_, nth): Flat => [at[0] + clear * Math.cos((2 * Math.PI * nth) / sides), at[1] + clear * Math.sin((2 * Math.PI * nth) / sides)]).every(isFree));
  };
  const isStraight: IsStraight = function* (one, other) {
    const steps = Math.ceil(apart(one, other) / stride);
    for (let step = 1; step < steps; step++) {
      const at: Flat = [one[0] + ((other[0] - one[0]) * step) / steps, one[1] + ((other[1] - one[1]) * step) / steps];
      if (!isKnown(at)) yield;
      if (!fits(at)) return false;
    }
    return true;
  };
  if (!fits(to)) return null;
  if (yield* isStraight(from, to)) return [to];

  const placeOf = ([column, row]: Flat): Flat => [from[0] + column * cell, from[1] + row * cell];
  const nameOf = ([column, row]: Flat): string => `${column},${row}`;
  const reached = new Map<string, { readonly metres: number; readonly before: string | null; readonly at: Flat }>([['0,0', { metres: 0, before: null, at: from }]]);
  const open = createMinHeap<Flat>();
  const done = new Set<string>();
  open.push([0, 0], 0);
  for (let next = open.pop(); next; next = open.pop()) {
    const name = nameOf(next);
    if (done.has(name)) continue;
    done.add(name);
    const here = reached.get(name)!;
    if (apart(here.at, to) < cell * 1.5 && (yield* isStraight(here.at, to))) {
      const way: Flat[] = [to];
      for (let at: string | null = name; at !== null; at = reached.get(at)!.before) way.unshift(reached.get(at)!.at);
      return yield* pulledStraight(way, isStraight);
    }
    for (let column = -1; column <= 1; column++) for (let row = -1; row <= 1; row++) {
      const beside: Flat = [next[0] + column, next[1] + row];
      const at = placeOf(beside);
      const metres = here.metres + cell * Math.hypot(column, row);
      const before = reached.get(nameOf(beside));
      if ((column === 0 && row === 0) || apart(at, from) > farthest || (before && before.metres <= metres)) continue;
      if (!isKnown(at)) yield;
      if (!fits(at)) continue;
      reached.set(nameOf(beside), { metres, before: name, at });
      open.push(beside, metres + apart(at, to));
    }
  }
  return null;
}

type IsStraight = (one: Flat, other: Flat) => Patient<boolean>;

function* pulledStraight(way: readonly Flat[], isStraight: IsStraight): Patient<readonly Flat[]> {
  const pulled: Flat[] = [];
  let here = 0;
  while (here < way.length - 1) {
    let next = way.length - 1;
    while (next > here + 1 && !(yield* isStraight(way[here]!, way[next]!))) next -= 1;
    pulled.push(way[next]!);
    here = next;
  }
  return pulled;
}

export function roomToStand(ground: Ground, floor: number): (at: Vec3) => boolean {
  const isSolid = solidIn(ground);
  return (at) => {
    const way = normalize(at);
    return Math.abs(ground.under(way).radius - floor) < WAY_ROUND.levels && WAY_ROUND.heights.every((over) => !isSolid(scale(way, floor + over)));
  };
}

export function waysOnFoot(from: Vec3, floor: number, ground: Ground, isKept: (at: Vec3) => boolean = () => false): (to: Vec3) => Patient<readonly Vec3[] | null> {
  const up = normalize(from);
  const ahead = normalize(cross(up, Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const aside = cross(up, ahead);
  const over = ([x, z]: Flat): Vec3 => add(from, add(scale(ahead, x), scale(aside, z)));
  const hasRoom = roomToStand(ground, floor);
  const ways = waysFrom([0, 0], (at) => !isKept(over(at)) && hasRoom(over(at)));
  return function* (to) {
    const away = sub(to, from);
    const way = yield* ways([dot(away, ahead), dot(away, aside)]);
    return way && [...way.slice(0, -1).map(over), to];
  };
}

export function staysOnFloor(ground: Ground, floor: number): Ground {
  return { ...ground, under: (direction) => ({ radius: ground.under(direction).radius > floor + WAY_ROUND.levels ? floor : ground.under(direction).radius }) };
}
