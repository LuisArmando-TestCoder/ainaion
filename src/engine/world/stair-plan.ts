/** @central How a stair winds round a mesa or butte and how a rope bridge hangs between two of them. A stair is found from the rock and the ground as they stand, so moving a rock moves its stair. TIMBER_PLAN holds how far a bridge spans, how steep a stair is and how wide; which rocks get which is planned in canyon-route.ts. */
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Clearance } from './forest.ts';
import { hash3 } from './noise.ts';
import { type RockModel, rockTopAt } from './rock-shapes.ts';
import type { Rock } from './rocks.ts';
import { PLANET } from './terrain-params.ts';
import { FULL_TURN, turned } from './turns.ts';

export const TIMBER_PLAN = {
  carriers: ['mesa', 'butte'],
  smallest: 0.5,
  bridge: { shortest: 9, longest: 190, steepest: 0.36, sag: 0.065, slack: 0.018, wide: 1.15, onRock: 0.9, above: 0.07, clears: 2.2, highestStep: 0.54 },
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
  readonly rocks: readonly [number, number];
}

export interface LastCanyon {
  readonly rock: number;
  readonly at: Vec3;
  readonly facing: Vec3;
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
  readonly lastCanyon: LastCanyon | undefined;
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

export const sagOver = (metres: number): number => Math.max(BRIDGE.sag * metres, metres * metres / (8 * PLANET.radius) + BRIDGE.slack * metres);

export function onSpan({ from, to }: Pick<BridgePlan, 'from' | 'to'>, deep: number, share: number): Vec3 {
  const radius = length(from) + (length(to) - length(from)) * share - 4 * deep * share * (1 - share);
  return scale(normalize([0, 1, 2].map((axis) => from[axis]! + (to[axis]! - from[axis]!) * share) as unknown as Vec3), radius);
}

export function bridgeEnds({ from, to }: Pick<BridgePlan, 'from' | 'to'>, radiusAt: RadiusAt): readonly [Vec3, Vec3] {
  const flat = normalize(sub(to, from));
  const rests = [add(add(from, scale(flat, -BRIDGE.onRock)), scale(normalize(from), BRIDGE.above)), add(add(to, scale(flat, BRIDGE.onRock)), scale(normalize(to), BRIDGE.above))] as const;
  const lifted = ([start, end]: readonly [Vec3, Vec3]): readonly [Vec3, Vec3] => {
    const metres = distanceBetween(start, end);
    const deep = sagOver(metres);
    const sinksBy = (side: 0 | 1): number => Math.max(0, ...Array.from({ length: 7 }, (_, step) => {
      const share = ((step / 7) * BRIDGE.clears) / metres;
      const on = onSpan({ from: start, to: end }, deep, side === 0 ? share : 1 - share);
      const aside = scale(levelAcross(flat, normalize(on)), BRIDGE.wide / 2);
      return Math.max(...[-1, 0, 1].map((edge) => radiusAt(normalize(add(on, scale(aside, edge)))))) + BRIDGE.above - length(on);
    }));
    return [add(start, scale(normalize(start), sinksBy(0))), add(end, scale(normalize(end), sinksBy(1)))];
  };
  return lifted(lifted(rests));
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

function reachesGround(shape: RockShape, treads: readonly TreadSpot[], radiusAt: RadiusAt, isClear: Clearance, isUnhindered: (at: Vec3) => boolean): readonly TreadSpot[] | undefined {
  const half = STAIR.wide / 2;
  const landUnder = ({ bearing, out }: Pick<TreadSpot, 'bearing' | 'out'>): number => radiusAt(normalize(shape.pointOn(bearing, out, 0)));
  for (const [index, tread] of treads.entries()) {
    const over = shape.base + tread.height;
    const land = Math.max(...[-half, 0, half].map((side) => landUnder({ bearing: tread.bearing, out: tread.out + side })));
    if (land > over + STAIR.rise * 2) return undefined;
    if (!isClear(normalize(shape.pointOn(tread.bearing, tread.out, 0)), half) || !isUnhindered(shape.pointOn(tread.bearing, tread.out, tread.height))) return undefined;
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

export interface Judged {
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

export function stairOn(shape: RockShape, bridges: readonly number[], radiusAt: RadiusAt, isClear: Clearance, isUnhindered: (at: Vec3) => boolean): Judged | undefined {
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
      const treads = reachesGround(shape, treadsDown(shape, landing, hand), radiusAt, isClear, isUnhindered);
      if (!treads || treads.length < 40 || isCoveredByItself(treads)) continue;
      const winds = Math.abs(treads.at(-1)!.bearing - treads[0]!.bearing) / FULL_TURN;
      const score = winds * 2 + Math.min(10, ...behind) * 0.05;
      if (!best || score > best.score) best = { score, seat: { bearing, hand, treads: treads.length } };
    }
  }
  return best;
}

export const chanceOf = (which: number, turn: number, salt: number): number => (hash3(which, turn, salt, 641) >>> 8) / 0x1000000;
export const alongOf = (shape: RockShape, bearing: number, hand: 1 | -1): Vec3 => {
  const { rock } = shape;
  const away = [0, 1, 2].map((axis) => rock.ahead[axis]! * -Math.sin(bearing) + rock.aside[axis]! * Math.cos(bearing)) as unknown as Vec3;
  return scale(away, hand);
};
export const outwardOf = ({ rock }: RockShape, bearing: number): Vec3 => normalize([0, 1, 2].map((axis) => rock.ahead[axis]! * Math.cos(bearing) + rock.aside[axis]! * Math.sin(bearing)) as unknown as Vec3);
export const levelAcross = (along: Vec3, up: Vec3): Vec3 => normalize(cross(along, up));
