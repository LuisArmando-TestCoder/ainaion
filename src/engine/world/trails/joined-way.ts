/** @central A way that joins two places, whatever they are: a gate and a wood, a bridge and a path, a door and another door. It knows nothing of planets or buildings. Whoever asks says in flat metres where the way begins and which way one leaves there, which ends would do, and what ground is free; an end may say too which way one leaves it. The way sets out straight ahead from its beginning, so it never comes at a gate from the side, goes round whatever is not free by the easiest walk over an even net, on which it turns by no more than one eighth of a circle at each step, never crosses its own ends, winds a little as paths do, and arrives at the nearest end it can reach. When there is no way through it says so instead of crossing something. JOINED_WAY holds the measures, and any of them can be given anew for one way. */
import { createMinHeap } from '../../math/min-heap.ts';
import type { Patient } from '../../math/patience.ts';
import { gradientNoise3 } from '../noise.ts';
import type { Flat } from '../woodland/stream.ts';

export const JOINED_WAY = {
  every: 1.15,
  net: 4,
  meets: { from: 0.8, to: 2.3, turns: 0.6 },
  straight: 8,
  room: 2.5,
  winds: { by: 2.4, metres: 46 },
  dearest: 6,
  hurries: 1.5,
  eases: { passes: 24, by: 0.6, tightest: 8 },
  rounds: 2,
  otherEnds: { tries: 4, apart: 24 },
  rests: 32,
} as const;

export interface JoinedWayPlan {
  readonly every: number;
  readonly net: number;
  readonly meets: { readonly from: number; readonly to: number; readonly turns: number };
  readonly straight: number;
  readonly room: number;
  readonly winds: { readonly by: number; readonly metres: number };
  readonly dearest: number;
  readonly hurries: number;
  readonly eases: { readonly passes: number; readonly by: number; readonly tightest: number };
  readonly rounds: number;
  readonly otherEnds: { readonly tries: number; readonly apart: number };
  readonly rests: number;
}

export interface WayEnd {
  readonly at: Flat;
  readonly leaves?: Flat;
}

export interface WayGround {
  readonly isFree: (at: Flat, metres: number) => boolean;
  readonly seed: number;
}

const apart = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.hypot(ax - bx, az - bz);
const between = ([ax, az]: Flat, [bx, bz]: Flat, share: number): Flat => [ax + (bx - ax) * share, az + (bz - az) * share];
const AROUND: readonly Flat[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

function isLegFree(from: Flat, to: Flat, { isFree }: WayGround, { net, room }: JoinedWayPlan): boolean {
  const looks = Math.ceil(apart(from, to) / (net / 2));
  return Array.from({ length: looks - 1 }, (_, look) => between(from, to, (look + 1) / looks)).every((at) => isFree(at, room));
}

const FINEST = 64;

function remembering({ isFree, seed }: WayGround): WayGround {
  const known = new Map<number, boolean>();
  return { seed, isFree: (at, metres) => {
    const key = Math.round(at[0] * FINEST) * 2 ** 26 + Math.round(at[1] * FINEST);
    const answer = known.get(key) ?? isFree(at, metres);
    known.set(key, answer);
    return answer;
  } };
}

function leadOf({ at, leaves }: WayEnd, { straight }: JoinedWayPlan): readonly Flat[] {
  if (!leaves) return [at];
  const long = Math.hypot(...leaves);
  return [0, 0.5, 1].map((share): Flat => [at[0] + (leaves[0] / long) * straight * share, at[1] + (leaves[1] / long) * straight * share]);
}

const EIGHTH = Math.PI / 4;
const bearing = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.atan2(bz - az, bx - ax);
const turnBetween = (one: number, other: number): number => Math.abs(Math.atan2(Math.sin(one - other), Math.cos(one - other)));
const headingOf = (line: readonly Flat[]): number => (Math.round(bearing(line[0]!, line.at(-1)!) / EIGHTH) + AROUND.length) % AROUND.length;

function* easiestWalk(setsOut: readonly Flat[], arrives: readonly Flat[], asked: WayGround, plan: JoinedWayPlan): Patient<readonly Flat[] | undefined> {
  const ground = remembering(asked);
  const { isFree, seed } = ground;
  const { net, meets, room, winds, dearest, rests } = plan;
  const [from, to] = [setsOut.at(-1)!, arrives[0]!];
  const reach = Math.ceil((apart(from, to) * dearest) / net) + 2;
  const side = 2 * reach + 1;
  const placeOf = (key: number): Flat => {
    const cell = Math.floor(key / AROUND.length);
    return [from[0] + ((cell % side) - reach) * net, from[1] + (Math.floor(cell / side) - reach) * net];
  };
  const dearAt = ([x, z]: Flat): number => 1 + winds.by * Math.max(0, 0.3 + gradientNoise3(x / winds.metres, 0.5, z / winds.metres, seed));
  const isArriving = (here: Flat, heading: number): boolean => {
    const metres = apart(here, to);
    if (metres < meets.from * net || metres > meets.to * net) return false;
    const last = bearing(here, to);
    return turnBetween(last, heading * EIGHTH) < meets.turns && (arrives.length === 1 || turnBetween(last, bearing(to, arrives.at(-1)!)) < meets.turns);
  };
  const setsOff = (heading: number): boolean => setsOut.length === 1 || turnBetween(heading * EIGHTH, bearing(setsOut[0]!, from)) < meets.turns;
  const start = (reach * side + reach) * AROUND.length;
  const starts = AROUND.map((_, heading) => start + heading).filter((key) => setsOut.length === 1 || key === start + headingOf(setsOut));
  const spent = new Map(starts.map((key) => [key, 0]));
  const cameFrom = new Map<number, number>();
  const settled = new Set<number>();
  const open = createMinHeap<number>();
  const most = (apart(from, to) + net) * dearest;
  starts.forEach((key) => open.push(key, 0));
  for (let key = open.pop(); key !== undefined; key = open.pop()) {
    if (settled.has(key)) continue;
    settled.add(key);
    if (settled.size % rests === 0) yield;
    const here = placeOf(key);
    if (isArriving(here, key % AROUND.length) && isLegFree(here, to, ground, plan)) {
      const walk = [here];
      for (let before = cameFrom.get(key); before !== undefined; before = cameFrom.get(before)) walk.unshift(placeOf(before));
      return walk;
    }
    for (const turn of [-1, 0, 1]) {
      const heading = (key + turn + AROUND.length) % AROUND.length;
      if (starts.includes(key) && !setsOff(heading)) continue;
      const [i, j] = AROUND[heading]!;
      const next = (Math.floor(key / AROUND.length) + j * side + i) * AROUND.length + heading;
      if (settled.has(next)) continue;
      const there = placeOf(next);
      const total = spent.get(key)! + apart(here, there) * dearAt(there);
      if (total + apart(there, to) > most || total >= (spent.get(next) ?? Infinity) || !isFree(there, room) || !isLegFree(here, there, ground, plan)) continue;
      spent.set(next, total);
      cameFrom.set(next, key);
      open.push(next, total + plan.hurries * apart(there, to));
    }
  }
  return undefined;
}

const bendAt = (before: Flat, at: Flat, after: Flat): number => {
  const [ax, az, bx, bz] = [at[0] - before[0], at[1] - before[1], after[0] - at[0], after[1] - at[1]];
  return (2 * Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz))) / Math.max(Math.hypot(ax, az) + Math.hypot(bx, bz), 1e-6);
};

function worstBend(line: readonly Flat[], index: number, at: Flat): number {
  const pointAt = (place: number): Flat => (place === index ? at : line[place]!);
  return Math.max(...[index - 1, index, index + 1].filter((middle) => middle > 0 && middle < line.length - 1).map((middle) => bendAt(pointAt(middle - 1), pointAt(middle), pointAt(middle + 1))));
}

function* eased(line: readonly Flat[], held: readonly [first: number, last: number], ground: WayGround, plan: JoinedWayPlan): Patient<readonly Flat[]> {
  const { eases, room } = plan;
  const now = [...line];
  for (let pass = 0; pass < eases.passes; pass++) {
    for (let index = held[0]; index < now.length - held[1]; index++) {
      const point = now[index]!;
      const moved = between(point, between(now[index - 1]!, now[index + 1]!, 0.5), eases.by);
      const bend = worstBend(now, index, moved);
      const isBetter = bend < 1 / eases.tightest || bend < worstBend(now, index, point);
      if (isBetter && ground.isFree(moved, room) && [index - 1, index + 1].every((beside) => isLegFree(moved, now[beside]!, ground, plan))) now[index] = moved;
    }
    yield;
  }
  return now;
}

const rounded = (line: readonly Flat[]): readonly Flat[] => [
  line[0]!,
  ...line.slice(1).flatMap((to, index) => [between(line[index]!, to, 0.25), between(line[index]!, to, 0.75)]),
  line.at(-1)!,
];

function evenly(line: readonly Flat[], every: number): readonly Flat[] {
  const metres = line.reduce<number[]>((sums, point, index) => [...sums, index === 0 ? 0 : sums[index - 1]! + apart(line[index - 1]!, point)], []);
  const count = Math.max(1, Math.round(metres.at(-1)! / every));
  let leg = 1;
  return Array.from({ length: count + 1 }, (_, index) => {
    const along = (metres.at(-1)! * index) / count;
    while (leg < line.length - 1 && metres[leg]! < along) leg++;
    const long = metres[leg]! - metres[leg - 1]!;
    return between(line[leg - 1]!, line[leg]!, long > 0 ? Math.min(1, (along - metres[leg - 1]!) / long) : 1);
  });
}

function endsToTry(from: Flat, ends: readonly WayEnd[], { otherEnds: { tries, apart: least } }: JoinedWayPlan): readonly WayEnd[] {
  return ends.toSorted((one, other) => apart(one.at, from) - apart(other.at, from))
    .reduce<readonly WayEnd[]>((kept, end) => (kept.length < tries && kept.every(({ at }) => apart(at, end.at) > least) ? [...kept, end] : kept), []);
}

export function* joinWayPatiently(from: WayEnd, ends: readonly WayEnd[], ground: WayGround, wished: Partial<JoinedWayPlan> = {}): Patient<readonly Flat[] | undefined> {
  const plan: JoinedWayPlan = { ...JOINED_WAY, ...wished };
  const setsOut = leadOf(from, plan);
  for (const end of endsToTry(from.at, ends, plan)) {
    const arrives = leadOf(end, plan).toReversed();
    const own = [...setsOut.slice(0, -1), ...arrives.slice(1)];
    const free: WayGround = { ...ground, isFree: (at, metres) => own.every((spot) => apart(spot, at) > metres) && ground.isFree(at, metres) };
    const walk = yield* easiestWalk(setsOut, arrives, free, plan);
    if (!walk) continue;
    const held = [Math.max(1, setsOut.length - 1), Math.max(1, arrives.length - 1)] as const;
    let line = yield* eased([...setsOut, ...walk.slice(1), ...arrives], held, free, plan);
    for (let round = 0; round < plan.rounds; round++) line = rounded(line);
    return evenly(line, plan.every);
  }
  return undefined;
}
