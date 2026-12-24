/** @central Chooses which mesas and buttes carry timber, and where. Flat-topped rocks standing within a rope's reach of each other are tied into small chains by bridges, and in every chain one or two rocks get a spiral stair from the ground to the top. Everything is found from the rocks and the ground as they stand, so moving a rock moves its stair. TIMBER_PLAN holds how far a bridge spans, how steep a stair is and how wide. */
import { cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Clearance } from './forest.ts';
import { hash3 } from './noise.ts';
import { type RockModel, rockTopAt } from './rock-shapes.ts';
import type { Rock } from './rocks.ts';
import { PLANET } from './terrain-params.ts';
import { FULL_TURN, turned } from './turns.ts';

export const TIMBER_PLAN = {
  carriers: ['mesa', 'butte'],
  smallest: 0.6,
  bridge: { shortest: 9, longest: 34, steepest: 0.2, headroom: 3, beside: 1.6, steps: 24, perRock: 2, rocksInChain: 4 },
  chains: 9,
  secondStairFrom: 3,
  stair: { rise: 0.18, run: 0.37, wide: 1.5, gap: 0.2, spreads: 0.32, flightTreads: 24, flatTreads: 4, bearings: 32, clearsBridge: 6.5, besideBridge: 2.4, headroom: 2.6, footRoom: 1.6 },
  landing: { along: 2.3, inside: 1.5, above: 0.1 },
  rim: { step: 0.1, slope: 0.8, over: 1, least: 0.85 },
} as const;

const { stair: STAIR, bridge: BRIDGE, rim: RIM, landing: LANDING } = TIMBER_PLAN;
const LEVELS = 96;

export type RadiusAt = (direction: Vec3) => number;

export interface RockShape {
  readonly rock: Rock;
  readonly base: number;
  readonly pointOn: (bearing: number, out: number, height: number) => Vec3;
  readonly outFrom: (height: number, bearing: number) => number;
  readonly topAt: (bearing: number, out: number) => number;
  readonly rimAt: (bearing: number) => Rim;
  readonly bearingOf: (direction: Vec3) => number;
}

export interface Rim {
  readonly bearing: number;
  readonly out: number;
  readonly height: number;
}

export interface TreadSpot {
  readonly bearing: number;
  readonly out: number;
  readonly height: number;
  readonly isFlat: boolean;
}

export interface StairPlan {
  readonly shape: RockShape;
  readonly hand: 1 | -1;
  readonly landing: { readonly bearing: number; readonly outer: number; readonly inner: number; readonly height: number };
  readonly treads: readonly TreadSpot[];
}

export interface BridgePlan {
  readonly from: Vec3;
  readonly to: Vec3;
}

export interface StairSeat {
  readonly rock: number;
  readonly bearing: number;
  readonly hand: 1 | -1;
  readonly treads: number;
}

export interface TimberPlan {
  readonly stairs: readonly StairSeat[];
  readonly bridges: readonly BridgePlan[];
}

function envelopeOf({ rings, segments, out, rise, top }: RockModel): Float32Array {
  const envelope = new Float32Array((LEVELS + 1) * segments);
  for (let segment = 0; segment < segments; segment++) {
    for (let level = 0; level <= LEVELS; level++) {
      const height = (level / LEVELS) * top;
      let farthest = 0;
      for (let ring = 0; ring < rings; ring++) {
        const [reached, risen] = [out[ring * segments + segment]!, rise[ring * segments + segment]!];
        if (risen >= height) farthest = Math.max(farthest, reached);
        const below = ring > 0 ? rise[(ring - 1) * segments + segment]! : risen;
        if (below < height && risen > height) {
          const before = out[(ring - 1) * segments + segment]!;
          farthest = Math.max(farthest, before + ((reached - before) * (height - below)) / (risen - below));
        }
      }
      envelope[level * segments + segment] = farthest;
    }
  }
  return envelope;
}

export function rockShapes(models: readonly RockModel[]): (rock: Rock) => RockShape {
  const envelopes = new Map<number, Float32Array>();
  return (rock) => {
    const model = models[rock.model]!;
    const envelope = envelopes.get(rock.model) ?? envelopeOf(model);
    envelopes.set(rock.model, envelope);
    const base = length(rock.foot);
    const topAt = (bearing: number, out: number): number => rockTopAt(model, (Math.cos(bearing) * out) / rock.size, (Math.sin(bearing) * out) / rock.size) * rock.size;
    return {
      rock,
      base,
      topAt,
      bearingOf: (direction) => Math.atan2(dot(direction, rock.aside), dot(direction, rock.ahead)),
      pointOn: (bearing, out, height) => {
        const upright = Math.sqrt((base + height) ** 2 - out * out);
        const [ahead, aside] = [Math.cos(bearing) * out, Math.sin(bearing) * out];
        return [0, 1, 2].map((axis) => rock.up[axis]! * upright + rock.ahead[axis]! * ahead + rock.aside[axis]! * aside) as unknown as Vec3;
      },
      outFrom: (height, bearing) => {
        const level = Math.max(0, Math.min(LEVELS, Math.floor((height / (model.top * rock.size)) * LEVELS)));
        const turn = (turned(bearing) / FULL_TURN) * model.segments;
        const first = Math.floor(turn) % model.segments;
        return rock.size * Math.max(envelope[level * model.segments + first]!, envelope[level * model.segments + ((first + 1) % model.segments)]!);
      },
      rimAt: (bearing) => {
        for (let out = rock.reach; out > RIM.over; out -= RIM.step) {
          const height = topAt(bearing, out);
          if (height > rock.top * RIM.least && topAt(bearing, out - RIM.over) - height < RIM.slope * RIM.over) return { bearing, out, height };
        }
        return { bearing, out: 0, height: rock.top };
      },
    };
  };
}

const metresBetween = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;
const isCarrier = ({ kind, size }: Rock): boolean => (TIMBER_PLAN.carriers as readonly string[]).includes(kind) && size > TIMBER_PLAN.smallest;

interface Link {
  readonly ends: readonly [number, number];
  readonly plan: BridgePlan;
  readonly metres: number;
}

function onSpan({ from, to }: BridgePlan, share: number): Vec3 {
  const radius = length(from) + (length(to) - length(from)) * share;
  return scale(normalize([0, 1, 2].map((axis) => from[axis]! + (to[axis]! - from[axis]!) * share) as unknown as Vec3), radius);
}

function linkBetween(ends: readonly [number, number], shapes: readonly RockShape[], radiusAt: RadiusAt, isClear: Clearance): Link | undefined {
  const [near, far] = [shapes[ends[0]]!, shapes[ends[1]]!];
  if (metresBetween(near.rock.up, far.rock.up) > near.rock.reach + far.rock.reach + BRIDGE.longest) return undefined;
  const [rim, other] = [near.rimAt(near.bearingOf(far.rock.up)), far.rimAt(far.bearingOf(near.rock.up))];
  if (rim.out < LANDING.inside + 0.5 || other.out < LANDING.inside + 0.5) return undefined;
  const plan = { from: near.pointOn(rim.bearing, rim.out, rim.height), to: far.pointOn(other.bearing, other.out, other.height) };
  const metres = length(sub(plan.to, plan.from));
  if (metres < BRIDGE.shortest || metres > BRIDGE.longest || Math.abs(length(plan.to) - length(plan.from)) > BRIDGE.steepest * metres) return undefined;
  for (let step = 2; step < BRIDGE.steps - 1; step++) {
    const at = onSpan(plan, step / BRIDGE.steps);
    const direction = normalize(at);
    if (radiusAt(direction) > length(at) - BRIDGE.headroom || !isClear(direction, BRIDGE.beside)) return undefined;
  }
  return { ends, plan, metres };
}

interface Chain {
  readonly rocks: readonly number[];
  readonly links: readonly Link[];
}

function chainsOf(links: readonly Link[], count: number): readonly Chain[] {
  const chainOf = Array.from({ length: count }, (_, index) => index);
  const degree = new Array<number>(count).fill(0);
  const taken: Link[] = [];
  const membersOf = (chain: number): number[] => chainOf.flatMap((each, index) => (each === chain ? [index] : []));
  for (const link of [...links].sort((a, b) => a.metres - b.metres)) {
    const [a, b] = link.ends;
    const [one, other] = [chainOf[a]!, chainOf[b]!];
    if (one === other || degree[a]! >= BRIDGE.perRock || degree[b]! >= BRIDGE.perRock || membersOf(one).length + membersOf(other).length > BRIDGE.rocksInChain) continue;
    membersOf(other).forEach((index) => (chainOf[index] = one));
    [degree[a], degree[b]] = [degree[a]! + 1, degree[b]! + 1];
    taken.push(link);
  }
  return [...new Set(taken.map(({ ends }) => chainOf[ends[0]]!))].map((chain) => ({ rocks: membersOf(chain), links: taken.filter(({ ends }) => chainOf[ends[0]] === chain) }));
}

const flatAt = (index: number): boolean => index % (STAIR.flightTreads + STAIR.flatTreads) >= STAIR.flightTreads;

function treadsDown(shape: RockShape, landing: StairPlan['landing'], hand: 1 | -1): readonly TreadSpot[] {
  const heights: number[] = [];
  for (let height = landing.height - STAIR.rise, index = 0; height > -2; index++) {
    heights.push(height);
    if (!flatAt(index)) height -= STAIR.rise;
  }
  const half = STAIR.wide / 2;
  const outs = heights.map(() => landing.outer - half);
  const bearings = heights.map(() => 0);
  for (let round = 0; round < 4; round++) {
    let bearing = landing.bearing + (hand * (LANDING.along / 2 + STAIR.run * 0.3)) / outs[0]!;
    heights.forEach((_, index) => {
      bearings[index] = bearing;
      bearing += (hand * STAIR.run) / outs[index]!;
    });
    heights.forEach((height, index) => {
      const spread = 0.9 / outs[index]!;
      const stone = Math.max(...[-1, -0.5, 0, 0.5, 1].map((share) => shape.outFrom(height - 0.4, bearings[index]! + share * spread)));
      outs[index] = stone + STAIR.gap + half;
    });
    const most = STAIR.spreads * STAIR.run;
    for (let index = heights.length - 2; index >= 0; index--) outs[index] = Math.max(outs[index]!, outs[index + 1]! - most);
    for (let index = 1; index < heights.length; index++) outs[index] = Math.max(outs[index]!, outs[index - 1]! - most);
  }
  return heights.map((height, index) => ({ height, out: outs[index]!, bearing: bearings[index]!, isFlat: flatAt(index) }));
}

function reachesGround(shape: RockShape, treads: readonly TreadSpot[], radiusAt: RadiusAt, isClear: Clearance): readonly TreadSpot[] | undefined {
  const half = STAIR.wide / 2;
  const landUnder = ({ bearing, out }: Pick<TreadSpot, 'bearing' | 'out'>): number => radiusAt(normalize(shape.pointOn(bearing, out, 0)));
  for (const [index, tread] of treads.entries()) {
    const over = shape.base + tread.height;
    const land = Math.max(...[-half, 0, half].map((side) => landUnder({ bearing: tread.bearing, out: tread.out + side })));
    if (land > over + STAIR.rise * 2) return undefined;
    if (!isClear(normalize(shape.pointOn(tread.bearing, tread.out, 0)), half)) return undefined;
    if (over > landUnder(tread) + STAIR.rise * 0.8) continue;
    const before = treads[index - 1];
    if (!before) return undefined;
    const onward = { bearing: tread.bearing + ((tread.bearing - before.bearing) * STAIR.footRoom) / STAIR.run, out: tread.out + 0.3 };
    const isOpen = [0.4, 0.7, 1].every((share) => [-half, 0, half].every((side) => Math.abs(landUnder({ bearing: tread.bearing + (onward.bearing - tread.bearing) * share, out: onward.out + side }) - over) < 0.45));
    return isOpen ? treads.slice(0, index) : undefined;
  }
  return undefined;
}

const isCoveredByItself = (treads: readonly TreadSpot[]): boolean => {
  const first = treads[0]!.bearing;
  const round = treads.findIndex(({ bearing }) => Math.abs(bearing - first) > FULL_TURN);
  return round > 0 && treads[0]!.height - treads[round]!.height < STAIR.headroom;
};

interface Judged {
  readonly seat: Omit<StairSeat, 'rock'>;
  readonly score: number;
}

function landingAt(shape: RockShape, bearing: number): StairPlan['landing'] {
  const rim = shape.rimAt(bearing);
  const stone = shape.outFrom(rim.height - 0.4, bearing);
  return { bearing, outer: Math.max(stone, rim.out) + STAIR.gap + STAIR.wide, inner: rim.out - LANDING.inside, height: rim.height + LANDING.above };
}

export function stairAt(shape: RockShape, { bearing, hand, treads }: Omit<StairSeat, 'rock'>): StairPlan {
  const landing = landingAt(shape, bearing);
  return { shape, hand, landing, treads: treadsDown(shape, landing, hand).slice(0, treads) };
}

function stairOn(shape: RockShape, bridges: readonly number[], radiusAt: RadiusAt, isClear: Clearance): Judged | undefined {
  let best: Judged | undefined;
  for (let step = 0; step < STAIR.bearings; step++) {
    const bearing = (step / STAIR.bearings) * FULL_TURN;
    const rim = shape.rimAt(bearing);
    if (rim.out < LANDING.inside + 1) continue;
    const landing = landingAt(shape, bearing);
    for (const hand of [1, -1] as const) {
      const below = bridges.map((bridge) => turned(hand * (bridge - bearing)) * rim.out);
      const behind = bridges.map((bridge) => turned(-hand * (bridge - bearing)) * rim.out);
      if (below.some((metres) => metres < STAIR.clearsBridge) || behind.some((metres) => metres < STAIR.besideBridge)) continue;
      const treads = reachesGround(shape, treadsDown(shape, landing, hand), radiusAt, isClear);
      if (!treads || treads.length < 40 || isCoveredByItself(treads)) continue;
      const winds = Math.abs(treads.at(-1)!.bearing - treads[0]!.bearing) / FULL_TURN;
      const score = winds * 2 + Math.min(10, ...behind) * 0.05;
      if (!best || score > best.score) best = { score, seat: { bearing, hand, treads: treads.length } };
    }
  }
  return best;
}

export function planTimber(rocks: readonly Rock[], models: readonly RockModel[], radiusAt: RadiusAt, isClear: Clearance): TimberPlan {
  const shapeOf = rockShapes(models);
  const carriers = rocks.flatMap((rock, index) => (isCarrier(rock) ? [index] : []));
  const shapes = carriers.map((index) => shapeOf(rocks[index]!));
  const links = shapes.flatMap((_, first) => shapes.slice(first + 1).flatMap((_, after) => linkBetween([first, first + 1 + after], shapes, radiusAt, isClear) ?? []));
  const chains = chainsOf(links, shapes.length)
    .map((chain) => {
      const stairs = chain.rocks.flatMap((index) => {
        const bridges = chain.links.filter(({ ends }) => ends.includes(index)).map(({ ends }) => shapes[index]!.bearingOf(shapes[ends[0] === index ? ends[1] : ends[0]]!.rock.up));
        const judged = stairOn(shapes[index]!, bridges, radiusAt, isClear);
        return judged ? [{ score: judged.score, seat: { rock: carriers[index]!, ...judged.seat } }] : [];
      });
      const wanted = chain.rocks.length >= TIMBER_PLAN.secondStairFrom ? 2 : 1;
      return { chain, stairs: stairs.sort((a, b) => b.score - a.score).slice(0, wanted) };
    })
    .filter(({ stairs }) => stairs.length > 0)
    .sort((a, b) => b.chain.rocks.length - a.chain.rocks.length || b.stairs[0]!.score - a.stairs[0]!.score)
    .slice(0, TIMBER_PLAN.chains);
  return { stairs: chains.flatMap(({ stairs }) => stairs.map(({ seat }) => seat)), bridges: chains.flatMap(({ chain }) => chain.links.map(({ plan }) => plan)) };
}

export const chanceOf = (which: number, turn: number, salt: number): number => (hash3(which, turn, salt, 641) >>> 8) / 0x1000000;
export const alongOf = (shape: RockShape, bearing: number, hand: 1 | -1): Vec3 => {
  const { rock } = shape;
  const away = [0, 1, 2].map((axis) => rock.ahead[axis]! * -Math.sin(bearing) + rock.aside[axis]! * Math.cos(bearing)) as unknown as Vec3;
  return scale(away, hand);
};
export const outwardOf = ({ rock }: RockShape, bearing: number): Vec3 => normalize([0, 1, 2].map((axis) => rock.ahead[axis]! * Math.cos(bearing) + rock.aside[axis]! * Math.sin(bearing)) as unknown as Vec3);
export const levelAcross = (along: Vec3, up: Vec3): Vec3 => normalize(cross(along, up));
