/** @central The short way on foot round whatever stands between two near places, for somebody who wants to sit, lie down or reach a table. It lays a small grid over the floor, asks whether a body fits at each spot, and walks it with A*; then it pulls the way straight wherever one can go straight. It knows no furniture: `isFree` tells it whether there is floor and room at one spot, and a spot is asked only when the search comes by it, so an open floor costs a handful of questions. */
import { createMinHeap } from '../math/min-heap.ts';
import { add, cross, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { solidIn } from './surface.ts';
import type { Ground } from './walker.ts';

export type Flat = readonly [x: number, z: number];
export type IsFree = (at: Flat) => boolean;

export const WAY_ROUND = { cell: 0.17, clear: 0.24, sides: 6, stride: 0.1, loosens: 0.32, farthest: 3.2, levels: 0.24, heights: [0.6, 1.05] } as const;

export type WayBuild = Readonly<Record<'cell' | 'clear' | 'sides' | 'stride' | 'loosens' | 'farthest', number>>;

const apart = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.hypot(ax - bx, az - bz);

export function wayRound(from: Flat, to: Flat, isFree: IsFree, build: WayBuild = WAY_ROUND): readonly Flat[] | null {
  const { cell, clear, sides, stride, loosens, farthest } = build;
  const known = new Map<string, boolean>();
  const fits = (at: Flat): boolean => {
    const key = `${Math.round(at[0] / 0.02)},${Math.round(at[1] / 0.02)}`;
    const told = known.get(key);
    if (told !== undefined) return told;
    const isAtEnd = apart(at, from) < loosens || apart(at, to) < loosens;
    const answer = isFree(at) && (isAtEnd || Array.from({ length: sides }, (_, nth): Flat => [at[0] + clear * Math.cos((2 * Math.PI * nth) / sides), at[1] + clear * Math.sin((2 * Math.PI * nth) / sides)]).every(isFree));
    known.set(key, answer);
    return answer;
  };
  const isStraight = (one: Flat, other: Flat): boolean => {
    const steps = Math.ceil(apart(one, other) / stride);
    for (let step = 1; step < steps; step++) if (!fits([one[0] + ((other[0] - one[0]) * step) / steps, one[1] + ((other[1] - one[1]) * step) / steps])) return false;
    return true;
  };
  if (!fits(to)) return null;
  if (isStraight(from, to)) return [to];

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
    if (apart(here.at, to) < cell * 1.5 && isStraight(here.at, to)) {
      const way: Flat[] = [to];
      for (let at: string | null = name; at !== null; at = reached.get(at)!.before) way.unshift(reached.get(at)!.at);
      return pulledStraight(way, isStraight);
    }
    for (let column = -1; column <= 1; column++) for (let row = -1; row <= 1; row++) {
      const beside: Flat = [next[0] + column, next[1] + row];
      const at = placeOf(beside);
      const metres = here.metres + cell * Math.hypot(column, row);
      const known = reached.get(nameOf(beside));
      if ((column === 0 && row === 0) || apart(at, from) > farthest || (known && known.metres <= metres) || !fits(at)) continue;
      reached.set(nameOf(beside), { metres, before: name, at });
      open.push(beside, metres + apart(at, to));
    }
  }
  return null;
}

function pulledStraight(way: readonly Flat[], isStraight: (one: Flat, other: Flat) => boolean): readonly Flat[] {
  const pulled: Flat[] = [];
  let here = 0;
  while (here < way.length - 1) {
    let next = way.length - 1;
    while (next > here + 1 && !isStraight(way[here]!, way[next]!)) next -= 1;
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

export function wayOnFoot(from: Vec3, to: Vec3, ground: Ground, isKept: (at: Vec3) => boolean = () => false): readonly Vec3[] | null {
  const up = normalize(to);
  const ahead = normalize(cross(up, Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const aside = cross(up, ahead);
  const over = ([x, z]: Flat): Vec3 => add(to, add(scale(ahead, x), scale(aside, z)));
  const away = sub(from, to);
  const flat: Flat = [away[0] * ahead[0] + away[1] * ahead[1] + away[2] * ahead[2], away[0] * aside[0] + away[1] * aside[1] + away[2] * aside[2]];
  const hasRoom = roomToStand(ground, length(to));
  return wayRound(flat, [0, 0], (at) => !isKept(over(at)) && hasRoom(over(at)))?.map(over) ?? null;
}

export function staysOnFloor(ground: Ground, floor: number): Ground {
  return { ...ground, under: (direction) => ({ radius: ground.under(direction).radius > floor + WAY_ROUND.levels ? floor : ground.under(direction).radius }) };
}
