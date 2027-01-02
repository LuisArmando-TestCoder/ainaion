/** @central The footpaths over the coloured ranges and the wooden fences beside them. Each range has one trail: up from the meadow by the gentlest way to its highest crest, and down another side. The fence is a row of posts on both hands, none quite upright or evenly spaced, with rails that sag, tilt and here and there have come down. The posts and rails listed here are what is drawn and what stops a walker. SIERRA_TRAIL holds the way, FENCE the wood. */
import { createMinHeap } from '../math/min-heap.ts';
import { add, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { hash3 } from './noise.ts';
import type { Path } from './paths.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { SIERRA, type Sierra, sierrasOf } from './sierra.ts';
import { PLANET } from './terrain-params.ts';

export const SIERRA_TRAIL = {
  cell: 2,
  within: 32,
  startsAt: SIERRA.reach + 3,
  gentle: 0.17,
  bearings: 40,
  wayDownTurns: 1.7,
  sharedCosts: 12,
  smoothPasses: 14,
  step: 1.1,
  logsFrom: 0.16,
  logHalf: 0.92,
  logThick: 0.075,
  logLies: 0.01,
  looksAhead: 8,
  looksFrom: 7,
} as const;

export const FENCE = {
  aside: 1.3,
  spacing: 2.3,
  unevenSpacing: 0.35,
  tall: 1.02,
  unevenTall: 0.2,
  leans: 0.16,
  thick: 0.07,
  rails: [0.42, 0.86],
  railThick: 0.042,
  sags: 0.07,
  missing: 0.07,
  fallen: 0.09,
  clearOfTrail: 1.02,
  solid: 0.13,
  startsAfter: 2,
} as const;

type Flat = readonly [x: number, y: number];
type Span = readonly [from: Flat, to: Flat];

export interface FencePost {
  readonly foot: Vec3;
  readonly top: Vec3;
}

export interface FenceRail {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly sag: number;
}

export interface SierraTrail {
  readonly sierra: Sierra;
  readonly path: Path;
  readonly posts: readonly FencePost[];
  readonly rails: readonly FenceRail[];
  readonly logs: readonly (readonly [Vec3, Vec3])[];
  readonly steps: readonly Span[];
  readonly spans: readonly Span[];
}

const T = SIERRA_TRAIL;
const SIDE = 2 * Math.ceil((T.startsAt + 2) / T.cell) + 1;
const HALF = (SIDE - 1) / 2;
const SALT = 280;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]] as const;

const towards = ({ up, ahead, aside }: Sierra, [x, y]: Flat): Vec3 => normalize(add(up, add(scale(ahead, x / PLANET.radius), scale(aside, y / PLANET.radius))));
export const flatOn = ({ ahead, aside, up }: Sierra, direction: Vec3): Flat => [(dot(direction, ahead) / dot(direction, up)) * PLANET.radius, (dot(direction, aside) / dot(direction, up)) * PLANET.radius];
const gap = (a: Flat, b: Flat): number => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
const between = (a: Flat, b: Flat, share: number): Flat => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];

function gentlestWay(heightAt: (at: Flat) => number): readonly Flat[] {
  const place = (cell: number): Flat => [((cell % SIDE) - HALF) * T.cell, (Math.floor(cell / SIDE) - HALF) * T.cell];
  const heights = Float64Array.from({ length: SIDE * SIDE }, (_, cell) => heightAt(place(cell)));
  let crest = HALF * SIDE + HALF;
  heights.forEach((height, cell) => {
    if (gap(place(cell), [0, 0]) < T.within && height > heights[crest]!) crest = cell;
  });
  const spent = new Float64Array(SIDE * SIDE).fill(Infinity);
  const cameFrom = new Int32Array(SIDE * SIDE).fill(-1);
  const open = createMinHeap<number>();
  spent[crest] = 0;
  open.push(crest, 0);
  const settled = new Uint8Array(SIDE * SIDE);
  for (let cell = open.pop(); cell !== undefined; cell = open.pop()) {
    if (settled[cell]) continue;
    settled[cell] = 1;
    const [column, row] = [cell % SIDE, Math.floor(cell / SIDE)];
    for (const [dx, dy] of STEPS) {
      const [x, y] = [column + dx, row + dy];
      if (x < 0 || y < 0 || x >= SIDE || y >= SIDE) continue;
      const next = y * SIDE + x;
      const metres = Math.sqrt(dx * dx + dy * dy) * T.cell;
      const total = spent[cell]! + metres * (1 + (Math.abs(heights[next]! - heights[cell]!) / metres / T.gentle) ** 2);
      if (total >= spent[next]!) continue;
      spent[next] = total;
      cameFrom[next] = cell;
      open.push(next, total);
    }
  }
  const cellAt = (turn: number): number => (Math.round((T.startsAt * Math.sin(turn)) / T.cell) + HALF) * SIDE + Math.round((T.startsAt * Math.cos(turn)) / T.cell) + HALF;
  const rims = Array.from({ length: T.bearings }, (_, index) => (index / T.bearings) * 2 * Math.PI).sort((a, b) => spent[cellAt(a)]! - spent[cellAt(b)]!);
  const apart = (a: number, b: number): number => Math.acos(Math.cos(a - b));
  const wayFrom = (turn: number): readonly number[] => {
    const way: number[] = [];
    for (let cell = cellAt(turn); cell >= 0; cell = cameFrom[cell]!) way.push(cell);
    return way;
  };
  const up = wayFrom(rims[0]!);
  const climbed = new Set(up);
  const descents = rims.filter((turn) => apart(turn, rims[0]!) > T.wayDownTurns).map((turn) => {
    const way = wayFrom(turn);
    const parts = way.findIndex((cell) => climbed.has(cell));
    return { own: way.slice(0, parts), parts: way[parts]!, cost: spent[cellAt(turn)]! + T.sharedCosts * (way.length - parts) };
  });
  const down = descents.reduce((best, way) => (way.cost < best.cost ? way : best));
  return [...up.slice(0, up.indexOf(down.parts) + 1), ...[...down.own].reverse()].map(place);
}

function evenly(points: readonly Flat[], step: number): readonly Flat[] {
  const even: Flat[] = [points[0]!];
  let left = step;
  points.slice(1).forEach((point, index) => {
    const before = points[index]!;
    const metres = gap(before, point);
    for (; left <= metres; left += step) even.push(between(before, point, left / metres));
    left -= metres;
  });
  return even;
}

function smoothed(points: readonly Flat[]): readonly Flat[] {
  let line = points;
  for (let pass = 0; pass < T.smoothPasses; pass++) line = line.map((point, index) => (index === 0 || index === line.length - 1 ? point : between(point, between(line[index - 1]!, line[index + 1]!, 0.5), 0.6)));
  return evenly(line, T.step);
}

function trailOver(planet: Planet, sierra: Sierra, name: number): SierraTrail {
  const directionOf = (at: Flat): Vec3 => towards(sierra, at);
  const heightAt = (at: Flat): number => surfaceRadius(planet, directionOf(at)) - PLANET.radius;
  const middle = scale(sierra.up, PLANET.radius);
  const localOf = (at: Flat, lift: number): Vec3 => {
    const direction = directionOf(at);
    const away = sub(scale(direction, surfaceRadius(planet, direction) + lift), middle);
    return [dot(away, sierra.ahead), dot(away, sierra.up), dot(away, sierra.aside)];
  };
  const line = smoothed(evenly(gentlestWay(heightAt), T.cell));
  const roll = (index: number, which: number): number => (hash3(name, index, which, planet.seed + SALT) >>> 8) / 0x1000000;
  const headings = line.map((_, index): Flat => {
    const [before, after] = [line[Math.max(0, index - 1)]!, line[Math.min(line.length - 1, index + 1)]!];
    const metres = gap(before, after) || 1;
    return [(after[0] - before[0]) / metres, (after[1] - before[1]) / metres];
  });
  const posts: FencePost[] = [];
  const rails: FenceRail[] = [];
  const spans: Span[] = [];
  [1, -1].forEach((side, hand) => {
    const rowOf = line.map((point, index): Flat => [point[0] - headings[index]![1] * FENCE.aside * side, point[1] + headings[index]![0] * FENCE.aside * side]);
    const isClear = (at: Flat): boolean => line.every((point) => gap(point, at) > FENCE.clearOfTrail);
    let last: { readonly at: Flat; readonly post: FencePost } | undefined;
    let next = FENCE.startsAfter;
    for (let index = 0; index * T.step < line.length * T.step - FENCE.startsAfter; index++) {
      if (index * T.step < next) continue;
      const id = index * 2 + hand;
      next = index * T.step + FENCE.spacing * (1 + FENCE.unevenSpacing * (roll(id, 0) * 2 - 1));
      const at = rowOf[index]!;
      if (!isClear(at)) {
        last = undefined;
        continue;
      }
      const tall = FENCE.tall + FENCE.unevenTall * (roll(id, 1) * 2 - 1);
      const [foot, straight] = [localOf(at, -0.25), localOf(at, tall)];
      const post = { foot, top: [straight[0] + FENCE.leans * (roll(id, 2) * 2 - 1), straight[1], straight[2] + FENCE.leans * (roll(id, 3) * 2 - 1)] as Vec3 };
      posts.push(post);
      if (last && [0.25, 0.5, 0.75].every((share) => isClear(between(last!.at, at, share)))) {
        const before = last;
        const onPost = (of: FencePost, share: number): Vec3 => add(of.foot, scale(sub(of.top, of.foot), (share * FENCE.tall + 0.25) / (FENCE.tall + 0.25)));
        let holds = 0;
        FENCE.rails.forEach((height, rail) => {
          const luck = roll(id, 5 + rail);
          if (luck < FENCE.missing) return;
          const isFallen = luck < FENCE.missing + FENCE.fallen;
          holds += 1;
          const [slipFrom, slipTo] = [roll(id, 7 + rail), roll(id, 9 + rail)].map((slip) => (slip - 0.5) * 0.14);
          rails.push({ from: onPost(before.post, height + slipFrom!), to: isFallen ? onPost(post, 0.04) : onPost(post, height + slipTo!), sag: FENCE.sags * roll(id, 11 + rail) });
        });
        if (holds > 0) spans.push([before.at, at]);
      }
      last = { at, post };
    }
  });
  const steps = line.flatMap((point, index): readonly Span[] => {
    const next = line[index + 1];
    if (!next || Math.abs(heightAt(next) - heightAt(point)) / T.step < T.logsFrom) return [];
    const [hx, hy] = headings[index]!;
    const half = (hand: number): Flat => [point[0] - hy * T.logHalf * hand * (0.9 + 0.2 * roll(index, 13 + hand)), point[1] + hx * T.logHalf * hand * (0.9 + 0.2 * roll(index, 13 + hand))];
    return [[half(1), half(-1)]];
  });
  const logs = steps.map(([from, to]) => [localOf(from, T.logLies), localOf(to, T.logLies)] as const);
  const points = line.map(directionOf);
  return { sierra, path: { points, metres: (points.length - 1) * T.step }, posts, rails, logs, steps, spans };
}

export const sierraTrails = (planet: Planet): readonly SierraTrail[] => sierrasOf(planet.seed).map((sierra, index) => trailOver(planet, sierra, index));

export function sierraViewNear(trails: readonly SierraTrail[], from: Vec3): { readonly at: Vec3; readonly toward: Vec3 } | undefined {
  const nearest = [...trails].sort((a, b) => dot(b.sierra.up, from) - dot(a.sierra.up, from))[0];
  if (!nearest) return undefined;
  const { points } = nearest.path;
  const [start, onward] = [points[0]!, points[T.looksAhead]!];
  return { at: normalize(sub(start, scale(normalize(sub(onward, start)), T.looksFrom / PLANET.radius))), toward: onward };
}

const BIN = 3;
const binOf = ([x, y]: Flat): number => (Math.floor(x / BIN) + 64) * 128 + Math.floor(y / BIN) + 64;

export interface TrailGround {
  readonly topAt: (direction: Vec3) => number;
  readonly floorAt: (direction: Vec3) => number;
}

const BESIDE = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]] as const;

function binned(spans: readonly Span[]): (at: Flat) => readonly Span[] {
  const bins = new Map<number, Span[]>();
  for (const span of spans) {
    const reached = new Set<number>();
    for (let share = 0; share <= 1; share += 0.125) for (const [dx, dy] of BESIDE) {
      const [x, y] = between(span[0], span[1], share);
      reached.add(binOf([x + dx, y + dy]));
    }
    reached.forEach((bin) => bins.set(bin, [...(bins.get(bin) ?? []), span]));
  }
  return (at) => bins.get(binOf(at)) ?? [];
}

function metresFrom(at: Flat, [from, to]: Span): number {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const share = Math.min(1, Math.max(0, ((at[0] - from[0]) * dx + (at[1] - from[1]) * dy) / (dx * dx + dy * dy)));
  return gap(at, between(from, to, share));
}

export function createFences(planet: Planet, trails: readonly SierraTrail[]): TrailGround {
  const farthest = Math.cos((T.startsAt + 4) / PLANET.radius);
  const ranges = trails.map(({ sierra, spans, steps }) => ({ sierra, fencesNear: binned(spans), logsNear: binned(steps) }));
  const rangeAt = (direction: Vec3): (typeof ranges)[number] | undefined => ranges.find(({ sierra }) => dot(direction, sierra.up) >= farthest);
  const floorAt = (direction: Vec3): number => {
    const range = rangeAt(direction);
    if (!range) return -Infinity;
    const at = flatOn(range.sierra, direction);
    const beside = range.logsNear(at).reduce((least, log) => Math.min(least, metresFrom(at, log)), Infinity);
    return beside < T.logThick ? surfaceRadius(planet, direction) + T.logLies + Math.sqrt(T.logThick ** 2 - beside ** 2) : -Infinity;
  };
  return {
    floorAt,
    topAt: (direction) => {
      const range = rangeAt(direction);
      if (!range) return -Infinity;
      const at = flatOn(range.sierra, direction);
      return range.fencesNear(at).some((span) => metresFrom(at, span) < FENCE.solid) ? surfaceRadius(planet, direction) + FENCE.tall : floorAt(direction);
    },
  };
}
