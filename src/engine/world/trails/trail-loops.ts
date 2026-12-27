/** @central The paths of a country, walked and not drawn. A walker sets out from an older path and chases one point after another. Every new point lies a little further round, in the heart of a clearing if the wood opens near it, and the walker swings from side to side on the way. So it cannot help coming back: once it sees the start of its own path it chases that, and the path runs into itself, like a snake that bites its tail. The first walker who finds no way round from its start tries again a little further off. The next one starts from any path that is already there, so all of them hang together. A walker keeps to its side of a river, and only when the next point lies on the other side does it go straight across: there a bridge is laid. The low banks of a river are no sea, so a walker may tread them. */
import type { Patient } from '../../math/patience.ts';
import { gradientNoise3 } from '../noise.ts';
import { diceOf } from '../sanctuary-plan.ts';
import type { Flat } from '../woodland/stream.ts';

export const TRAIL_LOOPS = {
  most: 22,
  tries: 520,
  strays: { after: 12, metres: 5 },
  strides: 2,
  rests: 8,
  keeps: 3,
  leg: [46, 104],
  around: [0.85, 1.3],
  clearings: { draws: 62, rings: 4, around: 10, least: 0.5 },
  reached: 14,
  turnsWithin: 11,
  swings: { by: 1, metres: 40 },
  longest: 1100,
  bitesAfter: 190,
  sees: 46,
  bites: 2.6,
  bitesAhead: 8,
  looks: [6, 13],
  shuns: 7,
  lowBanks: 14,
  steepest: 0.6,
  leaves: 26,
  apart: 9,
  touches: 9,
  bridge: { stands: 1.5, longest: 62, fallsAway: 30, apart: 40, leans: 0.12 },
  salt: 806,
} as const;

export interface GapNear {
  readonly toEdge: number;
  readonly along: Flat;
}

export interface TrailGround {
  readonly start: Flat;
  readonly heightAt: (at: Flat) => number;
  readonly isOpen: (at: Flat) => boolean;
  readonly gapAt: (at: Flat) => GapNear | undefined;
  readonly clearedAt: (at: Flat) => number;
  readonly falls: readonly Flat[];
  readonly overHeight: number;
  readonly seed: number;
}

export interface TrailCrossing {
  readonly from: Flat;
  readonly to: Flat;
}

export interface TrailLoop {
  readonly line: readonly Flat[];
  readonly bitesAt: number;
}

export interface TrailWeb {
  readonly loops: readonly TrailLoop[];
  readonly crossings: readonly TrailCrossing[];
}

const T = TRAIL_LOOPS;
const TURN = 2 * Math.PI;
const apart = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.hypot(ax - bx, az - bz);
const ahead = ([x, z]: Flat, bearing: number, metres: number): Flat => [x + Math.cos(bearing) * metres, z + Math.sin(bearing) * metres];
const bearingOf = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.atan2(bz - az, bx - ax);
const turned = (from: number, to: number): number => ((((to - from + Math.PI) % TURN) + TURN) % TURN) - Math.PI;

interface Trodden {
  readonly tread: (line: readonly Flat[]) => void;
  readonly isNear: (at: Flat) => boolean;
}

function troddenGround(): Trodden {
  const cells = new Set<number>();
  const keyOf = ([x, z]: Flat): number => Math.floor(x / T.apart) * 92821 + Math.floor(z / T.apart);
  return {
    tread: (line) => line.forEach(([x, z]) => [-0.5, 0.5].forEach((i) => [-0.5, 0.5].forEach((j) => cells.add(keyOf([x + i * T.apart, z + j * T.apart]))))),
    isNear: (at) => cells.has(keyOf(at)),
  };
}

export function crossingsOf(line: readonly Flat[], gapAt: TrailGround['gapAt']): readonly TrailCrossing[] {
  const { stands } = T.bridge;
  const isWet = line.map((at) => (gapAt(at)?.toEdge ?? Infinity) < stands);
  return line.flatMap((_, index): readonly TrailCrossing[] => {
    if (!isWet[index] || isWet[index - 1] || index === 0) return [];
    const dry = isWet.indexOf(false, index);
    return dry < 0 ? [] : [{ from: line[index - 1]!, to: line[dry]! }];
  });
}

function isAcross(from: Flat, to: Flat, gapAt: TrailGround['gapAt']): boolean {
  const steps = Math.ceil(apart(from, to) / T.strides);
  const wet = Array.from({ length: steps + 1 }, (_, step) => (gapAt([from[0] + ((to[0] - from[0]) * step) / steps, from[1] + ((to[1] - from[1]) * step) / steps])?.toEdge ?? Infinity) < 0);
  return wet.filter((isWet, step) => isWet && !wet[step - 1]).length % 2 === 1;
}

function drawnToClearing(point: Flat, clearedAt: TrailGround['clearedAt']): Flat {
  const { draws, rings, around, least } = T.clearings;
  const spots = Array.from({ length: rings * around }, (_, index) => ahead(point, ((index % around) / around) * TURN, (draws * (1 + Math.floor(index / around))) / rings));
  const { at, open } = [point, ...spots].reduce<{ readonly at: Flat; readonly open: number }>((best, spot) => {
    const open = clearedAt(spot);
    return open > best.open ? { at: spot, open } : best;
  }, { at: point, open: 0 });
  return open >= least ? at : point;
}

function* walked({ clearedAt, gapAt, isOpen, heightAt, overHeight, seed }: TrailGround, trodden: Trodden, start: Flat, bearing: number, own: number, dice: () => number): Patient<TrailLoop | undefined> {
  const between = ([least, most]: readonly [number, number]): number => least + (most - least) * dice();
  const hand = dice() < 0.5 ? -1 : 1;
  const line: Flat[] = [start];
  let facing = bearing;
  let chasing = bearing;
  let chased = drawnToClearing(ahead(start, chasing, between(T.leg)), clearedAt);
  let crossing: number | undefined;
  let height = heightAt(start);
  let touching = 0;
  const nextPoint = (): void => {
    chasing += hand * between(T.around);
    chased = drawnToClearing(ahead(chased, chasing, between(T.leg)), clearedAt);
  };
  while (line.length * T.strides < T.longest) {
    const at = line.at(-1)!;
    const walkedMetres = line.length * T.strides;
    const old = line.slice(0, Math.max(0, line.length - Math.round(T.bitesAfter / T.strides)));
    const tail = old.reduce<number | undefined>((nearest, point, index) => (apart(point, at) < Math.min(T.sees, nearest === undefined ? Infinity : apart(old[nearest]!, at)) ? index : nearest), undefined);
    if (tail !== undefined && apart(old[tail]!, at) < T.bites) return { line: [...line, old[tail]!], bitesAt: tail };
    if (apart(at, chased) < T.reached) nextPoint();
    const aim = tail === undefined ? chased : line[tail + Math.round(T.bitesAhead / T.strides)]!;
    const swing = tail === undefined ? T.swings.by * 2 * gradientNoise3(walkedMetres / T.swings.metres, own + 0.5, 0.5, seed + T.salt) : 0;
    let wanted = bearingOf(at, aim) + swing;
    const here = gapAt(at);
    const look = T.looks.map((metres) => gapAt(ahead(at, facing, metres))).find((gap) => gap && gap.toEdge < T.shuns);
    if (crossing !== undefined) {
      wanted = crossing;
      if ((here?.toEdge ?? Infinity) > T.shuns && !look) crossing = undefined;
      else if ((here?.toEdge ?? Infinity) > T.shuns && line.length > 4 && (gapAt(line.at(-4)!)?.toEdge ?? Infinity) < (here?.toEdge ?? Infinity)) crossing = undefined;
    } else if (look) {
      const [ax, az] = look.along;
      if (isAcross(at, aim, gapAt)) {
        const over = Math.atan2(ax, -az);
        crossing = Math.abs(turned(over, bearingOf(at, aim))) < Math.PI / 2 ? over : over + Math.PI;
        wanted = crossing;
      } else {
        const down = Math.atan2(az, ax);
        const beside = Math.abs(turned(down, facing)) < Math.PI / 2 ? down : down + Math.PI;
        const nearer = gapAt(ahead(at, beside + 0.5, 4))?.toEdge ?? Infinity;
        const further = gapAt(ahead(at, beside - 0.5, 4))?.toEdge ?? Infinity;
        wanted = beside + (nearer > further ? 0.5 : -0.5);
      }
    }
    const most = T.strides / T.turnsWithin;
    facing += Math.max(-most, Math.min(most, turned(facing, wanted)));
    const next = ahead(at, facing, T.strides);
    if (walkedMetres > T.leaves && trodden.isNear(next)) touching++;
    if (touching > T.touches || !isOpen(next)) return undefined;
    const before = height;
    height = heightAt(next);
    const toWater = here?.toEdge ?? Infinity;
    const isInTheSea = toWater > T.lowBanks && height < overHeight;
    const isTooSteep = toWater > T.bridge.stands && Math.abs(height - before) > T.steepest * T.strides;
    if (isInTheSea || isTooSteep) return undefined;
    line.push(next);
    if (line.length % T.rests === 0) yield;
  }
  return undefined;
}

export function* walkTrailsPatiently(ground: TrailGround): Patient<TrailWeb> {
  const { start, gapAt, heightAt, falls, seed } = ground;
  const loops: TrailLoop[] = [];
  const crossings: TrailCrossing[] = [];
  const trodden = troddenGround();
  const isBridgeable = ({ from, to }: TrailCrossing): boolean => {
    const long = apart(from, to);
    return long < T.bridge.longest && Math.abs(heightAt(from) - heightAt(to)) < T.bridge.leans * long && falls.every((fall) => apart(fall, from) > T.bridge.fallsAway) && crossings.every((other) => apart(other.from, from) > T.bridge.apart);
  };
  for (let attempt = 0; attempt < T.tries && loops.length < T.most; attempt++) {
    const dice = diceOf(seed + T.salt, attempt);
    const parent = loops[Math.floor(dice() * loops.length)]?.line;
    const place = parent ? 1 + Math.floor(dice() * (parent.length - 2)) : 0;
    const from = parent ? parent[place]! : ahead(start, attempt * 2.4, Math.max(0, attempt - T.strays.after) * T.strays.metres);
    const bearing = parent ? bearingOf(parent[place - 1]!, parent[place + 1]!) + (dice() < 0.5 ? -1 : 1) * (0.9 + 0.5 * dice()) : dice() * TURN;
    if ((gapAt(from)?.toEdge ?? Infinity) < T.shuns) continue;
    const loop = yield* walked(ground, trodden, from, bearing, attempt, dice);
    yield;
    if (!loop) continue;
    const wet = crossingsOf(loop.line, gapAt);
    if (!wet.every(isBridgeable) || wet.some(({ from }, index) => wet.slice(index + 1).some((other) => apart(other.from, from) < T.bridge.apart))) continue;
    loops.push(loop);
    trodden.tread(loop.line);
    crossings.push(...wet);
  }
  return { loops, crossings };
}
