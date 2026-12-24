/** @central Ties the flat-topped canyon rocks into routes one can walk from top to top. The shortest bridges that stand clear are hung first, until every rock that a bridge can reach hangs together. Nothing may cross the giants' road, so where it parts two routes a stair stands on either side of it and one walks across. The last canyon is the farthest one along the route that starts nearest home. CANYON_ROUTE holds what keeps bridges apart and how many stairs a route gets. */
import type { Patient } from '../math/patience.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Clearance } from './forest.ts';
import type { RockModel } from './rock-shapes.ts';
import type { Rock } from './rocks.ts';
import { bridgeEnds, type BridgePlan, type Judged, type LastCanyon, onSpan, outwardOf, type RadiusAt, type RockShape, rockShapes, sagOver, stairOn, TIMBER_PLAN, type TimberPlan } from './stair-plan.ts';
import { PLANET } from './terrain-params.ts';
import { angleApart, FULL_TURN } from './turns.ts';

export const CANYON_ROUTE = {
  bridge: { headroom: 3, beside: 1.6, sampled: 1.2, endsFree: 2, perRock: 5, endsApart: 4.6, turns: [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1], dislikesSlope: 1.6, gentle: 0.2 },
  between: { aside: 3.4, over: 5 },
  besideStair: { aside: 3, over: 3.6, under: 2.4 },
  rocksPerStair: 7,
  hopsBetweenStairs: 3,
  last: { bearings: 48, fromRim: [1.3, 1.8, 2.4, 3], level: 0.4, round: 1.2, besideTimber: 4, open: [6, 10, 16, 24, 34, 46, 60], drop: 7, aside: 6 },
} as const;

const { bridge: SPAN, between: BETWEEN, besideStair: BESIDE, last: LAST } = CANYON_ROUTE;
const { bridge: BRIDGE, landing: LANDING } = TIMBER_PLAN;

interface Pair {
  readonly ends: readonly [number, number];
  readonly cost: number;
}

interface Span extends Pair {
  readonly plan: BridgePlan;
  readonly bearings: readonly [number, number];
  readonly metres: number;
  readonly points: readonly Vec3[];
}

const metresBetween = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;
const isCarrier = ({ kind, size }: Rock): boolean => (TIMBER_PLAN.carriers as readonly string[]).includes(kind) && size > TIMBER_PLAN.smallest;
const besideMetres = (a: Vec3, b: Vec3): number => length(tangentPart(sub(a, b), normalize(b)));

function spanBetween(shapes: readonly RockShape[], indices: readonly number[], ends: readonly [number, number], turns: readonly [number, number]): Span | undefined {
  const [near, far] = [shapes[ends[0]]!, shapes[ends[1]]!];
  const bearings = [near.bearingOf(far.rock.up) + turns[0], far.bearingOf(near.rock.up) + turns[1]] as const;
  const [rim, other] = [near.rimAt(bearings[0]), far.rimAt(bearings[1])];
  if (Math.min(rim.out, other.out) < LANDING.inside + 0.5) return undefined;
  const plan: BridgePlan = { from: near.pointOn(rim.bearing, rim.out, rim.height), to: far.pointOn(other.bearing, other.out, other.height), rocks: [indices[ends[0]]!, indices[ends[1]]!] };
  const metres = distanceBetween(plan.to, plan.from);
  const slope = Math.abs(length(plan.to) - length(plan.from)) / metres;
  if (metres < BRIDGE.shortest || metres > BRIDGE.longest || slope > BRIDGE.steepest) return undefined;
  const count = Math.ceil(metres / SPAN.sampled);
  const deep = sagOver(metres);
  return { ends, plan, bearings, metres, cost: metres * (1 + SPAN.dislikesSlope * Math.max(0, slope - SPAN.gentle)), points: Array.from({ length: count + 1 }, (_, step) => onSpan(plan, deep, step / count)) };
}

function standsClear({ plan, points }: Span, radiusAt: RadiusAt, isClear: Clearance): boolean {
  if (bridgeEnds(plan, radiusAt).some((end) => length(end) - radiusAt(normalize(end)) > BRIDGE.highestStep)) return false;
  const aside = normalize(cross(sub(plan.to, plan.from), plan.from));
  const free = Math.ceil(SPAN.endsFree / SPAN.sampled);
  return points.slice(free, -free).every((at) => {
    const [direction, level] = [normalize(at), length(at) - SPAN.headroom];
    if (!isClear(direction, SPAN.beside)) return false;
    return [-SPAN.beside, 0, SPAN.beside].every((side) => radiusAt(normalize(add(at, scale(aside, side)))) < level);
  });
}

function keepsApart(span: Span, other: Span): boolean {
  const middleOf = ({ points }: Span): Vec3 => points[points.length >> 1]!;
  if (distanceBetween(middleOf(span), middleOf(other)) > (span.metres + other.metres) / 2 + BETWEEN.aside) return true;
  return span.points.every((at) => other.points.every((beside) => distanceBetween(at, beside) > BETWEEN.aside + BETWEEN.over || Math.abs(length(at) - length(beside)) > BETWEEN.over || besideMetres(at, beside) > BETWEEN.aside));
}

const isFarOnRim = (shape: RockShape, one: number, other: number, metres: number): boolean => Math.abs(angleApart(one, other)) * shape.rimAt(one).out > metres;

interface Groups {
  readonly of: (index: number) => number;
  readonly join: (a: number, b: number) => void;
}

function groupsOf(count: number): Groups {
  const parent = Array.from({ length: count }, (_, index) => index);
  const of = (index: number): number => (parent[index] === index ? index : (parent[index] = of(parent[index]!)));
  return { of, join: (a, b) => void (parent[of(a)] = of(b)) };
}

function pairsWithin(shapes: readonly RockShape[], indices: readonly number[]): readonly Pair[] {
  return shapes
    .flatMap((near, a) => shapes.slice(a + 1).flatMap((far, after): Pair[] => {
      if (metresBetween(near.rock.up, far.rock.up) > near.rock.reach + far.rock.reach + BRIDGE.longest) return [];
      const ends = [a, a + 1 + after] as const;
      const straight = spanBetween(shapes, indices, ends, [0, 0]);
      return straight ? [{ ends, cost: straight.cost }] : [];
    }))
    .sort((a, b) => a.cost - b.cost);
}

function* hangBridges(shapes: readonly RockShape[], indices: readonly number[], groups: Groups, radiusAt: RadiusAt, isClear: Clearance): Patient<readonly Span[]> {
  const hung: Span[] = [];
  const bearingsOn = (rock: number): readonly number[] => hung.flatMap(({ ends, bearings }) => ends.flatMap((end, side) => (end === rock ? [bearings[side]!] : [])));
  for (const { ends } of pairsWithin(shapes, indices)) {
    if (groups.of(ends[0]) === groups.of(ends[1])) continue;
    const others = [bearingsOn(ends[0]), bearingsOn(ends[1])] as const;
    if (others.some(({ length: many }) => many >= SPAN.perRock)) continue;
    const turnings = SPAN.turns.flatMap((one) => SPAN.turns.map((other) => [one, other] as const)).sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
    for (const turns of turnings) {
      const span = spanBetween(shapes, indices, ends, turns);
      const isRoomy = span && ends.every((end, side) => others[side]!.every((other) => isFarOnRim(shapes[end]!, span.bearings[side]!, other, SPAN.endsApart)));
      if (!isRoomy || !hung.every((other) => keepsApart(span, other)) || !standsClear(span, radiusAt, isClear)) continue;
      hung.push(span);
      groups.join(...ends);
      break;
    }
    yield;
  }
  return hung;
}

interface Stairway {
  readonly at: number;
  readonly judged: Judged;
}

const hopsFrom = (start: number, count: number, spans: readonly Span[]): readonly number[] => walkFrom(start, count, spans, () => 1);

function walkFrom(start: number, count: number, spans: readonly Span[], costOf: (span: Span) => number): readonly number[] {
  const away = new Array<number>(count).fill(Infinity);
  away[start] = 0;
  const open = [start];
  while (open.length > 0) {
    const here = open.pop()!;
    spans.forEach((span) => {
      if (!span.ends.includes(here)) return;
      const next = span.ends[0] === here ? span.ends[1] : span.ends[0];
      if (away[next] !== Infinity) return;
      away[next] = away[here]! + costOf(span);
      open.push(next);
    });
  }
  return away;
}

function* chooseStairs(shapes: readonly RockShape[], spans: readonly Span[], bridged: Groups, radiusAt: RadiusAt, isClear: Clearance): Patient<readonly Stairway[]> {
  const possible: (Judged | undefined)[] = [];
  for (const [index, shape] of shapes.entries()) {
    const bearings = spans.flatMap((span) => span.ends.flatMap((end, side) => (end === index ? [span.bearings[side]!] : [])));
    const passing = spans.filter((span) => !span.ends.includes(index)).flatMap(({ points }) => points.filter((at) => metresBetween(normalize(at), shape.rock.up) < shape.rock.reach + 8));
    const isUnhindered = (at: Vec3): boolean => passing.every((over) => {
      const rises = length(over) - length(at);
      return rises > BESIDE.over || rises < -BESIDE.under || besideMetres(at, over) > BESIDE.aside;
    });
    possible.push(stairOn(shape, bearings, radiusAt, isClear, isUnhindered));
    yield;
  }
  const able = possible.flatMap((judged, at) => (judged ? [{ at, judged }] : []));
  const chosen = new Map<number, Stairway>();
  const crossed = groupsOf(shapes.length);
  spans.forEach(({ ends }) => crossed.join(...ends));
  able
    .flatMap((one, index) => able.slice(index + 1).map((other) => ({ one, other, metres: metresBetween(shapes[one.at]!.rock.up, shapes[other.at]!.rock.up) })))
    .sort((a, b) => a.metres - b.metres)
    .forEach(({ one, other }) => {
      if (crossed.of(one.at) === crossed.of(other.at)) return;
      crossed.join(one.at, other.at);
      [one, other].forEach((stairway) => chosen.set(stairway.at, stairway));
    });
  const sizeOf = (group: number): number => shapes.filter((_, index) => bridged.of(index) === group).length;
  [...able].sort((a, b) => b.judged.score - a.judged.score).forEach((stairway) => {
    const group = bridged.of(stairway.at);
    const there = [...chosen.keys()].filter((at) => bridged.of(at) === group);
    if (there.length >= Math.ceil(sizeOf(group) / CANYON_ROUTE.rocksPerStair)) return;
    const hops = hopsFrom(stairway.at, shapes.length, spans);
    if (there.every((at) => hops[at]! >= CANYON_ROUTE.hopsBetweenStairs)) chosen.set(stairway.at, stairway);
  });
  return [...chosen.values()];
}

function restOn(shape: RockShape, timber: readonly number[], spans: readonly Span[], radiusAt: RadiusAt): Omit<LastCanyon, 'rock'> | undefined {
  let best: { readonly score: number; readonly at: Vec3; readonly facing: Vec3 } | undefined;
  for (let step = 0; step < LAST.bearings; step++) {
    const bearing = (step / LAST.bearings) * FULL_TURN;
    if (!timber.every((other) => isFarOnRim(shape, bearing, other, LAST.besideTimber))) continue;
    const rim = shape.rimAt(bearing);
    for (const inside of LAST.fromRim) {
      const out = rim.out - inside;
      if (out < 0.5) break;
      const at = shape.pointOn(bearing, out, shape.topAt(bearing, out));
      const up = normalize(at);
      const facing = normalize(tangentPart(outwardOf(shape, bearing), up));
      const aside = cross(up, facing);
      const levelBeside = (turn: number): number => radiusAt(normalize(add(at, add(scale(facing, Math.cos(turn) * LAST.round), scale(aside, Math.sin(turn) * LAST.round))))) - length(at);
      if (!Array.from({ length: 8 }, (_, turn) => levelBeside((turn / 8) * FULL_TURN)).every((rises) => Math.abs(rises) < LAST.level)) continue;
      const drops = LAST.open.map((metres) => {
        const over = scale(normalize(add(at, scale(facing, metres))), length(at));
        const isHung = spans.some(({ points }) => points.some((each) => besideMetres(each, over) < LAST.aside));
        return isHung ? -1 : length(at) - Math.max(...[-2.5, 0, 2.5].map((side) => radiusAt(normalize(add(over, scale(aside, side))))));
      });
      if (Math.min(...drops) < LAST.drop) continue;
      const score = drops.reduce((sum, drop) => sum + drop, 0) / drops.length - inside * 0.2;
      if (!best || score > best.score) best = { score, at, facing };
      break;
    }
  }
  return best && { at: best.at, facing: best.facing };
}

function lastOf(shapes: readonly RockShape[], indices: readonly number[], spans: readonly Span[], stairs: readonly Stairway[], home: Vec3, radiusAt: RadiusAt): LastCanyon | undefined {
  const first = [...stairs].sort((a, b) => metresBetween(shapes[a.at]!.rock.up, home) - metresBetween(shapes[b.at]!.rock.up, home))[0];
  if (!first) return undefined;
  const away = walkFrom(first.at, shapes.length, spans, ({ metres }) => metres);
  const farthest = shapes.map((_, index) => index).filter((index) => away[index]! < Infinity).sort((a, b) => away[b]! - away[a]!);
  for (const index of farthest) {
    const timber = [...spans.flatMap((span) => span.ends.flatMap((end, side) => (end === index ? [span.bearings[side]!] : []))), ...stairs.flatMap(({ at, judged }) => (at === index ? [judged.seat.bearing] : []))];
    const rest = restOn(shapes[index]!, timber, spans, radiusAt);
    if (rest) return { rock: indices[index]!, ...rest };
  }
  return undefined;
}

export function* planTimberPatiently(rocks: readonly Rock[], models: readonly RockModel[], radiusAt: RadiusAt, isClear: Clearance, home: Vec3): Patient<TimberPlan> {
  const shapeOf = rockShapes(models);
  const indices = rocks.flatMap((rock, index) => (isCarrier(rock) ? [index] : []));
  const shapes = indices.map((index) => shapeOf(rocks[index]!));
  const groups = groupsOf(shapes.length);
  const spans = yield* hangBridges(shapes, indices, groups, radiusAt, isClear);
  const stairs = yield* chooseStairs(shapes, spans, groups, radiusAt, isClear);
  return { stairs: stairs.map(({ at, judged }) => ({ rock: indices[at]!, ...judged.seat })), bridges: spans.map(({ plan }) => plan), lastCanyon: lastOf(shapes, indices, spans, stairs, home, radiusAt) };
}
