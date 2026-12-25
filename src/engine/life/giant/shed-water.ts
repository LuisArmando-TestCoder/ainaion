/** @central The water a giant's foot carries up out of a lake and lets go. How much still runs off follows from how deep the foot stood and how long ago it left the ground. A picture needs where each foot is and how much it let go a moment ago: `packShedding` lays out that short past for every foot that sheds. */
import type { Foot } from './gait.ts';
import type { Giant } from './pair.ts';
import { LEG_NAMES, type LegName } from './plan.ts';
import type { Vec3 } from '../../math/vec3.ts';

export const SHED_WATER = {
  runsOffSeconds: 1.8,
  startsWithin: 0.12,
  fullDepth: 0.6,
  shallowest: 0.7,
  fullest: 0.85,
  moments: 9,
  momentSeconds: 0.16,
} as const;

export const SHED_FLOATS = { header: 4, moment: 8 } as const;
export const SHEDDING_FEET = LEG_NAMES.length * 2;
export const SHEDDING_FLOATS = SHED_FLOATS.header + SHEDDING_FEET * SHED_WATER.moments * SHED_FLOATS.moment;

export interface SheddingFoot {
  readonly leg: LegName;
  readonly moments: readonly { readonly foot: Foot; readonly amount: number }[];
}

export function shedAmount(liftedFor: number, waterDepth: number): number {
  if (liftedFor <= 0 || waterDepth <= 0) return 0;
  const carried = SHED_WATER.shallowest + (1 - SHED_WATER.shallowest) * Math.min(1, waterDepth / SHED_WATER.fullDepth);
  return SHED_WATER.fullest * carried * Math.min(1, liftedFor / SHED_WATER.startsWithin) * Math.exp(-((liftedFor / SHED_WATER.runsOffSeconds) ** 2));
}

export function shedNow(giant: Giant, leg: LegName, depthAt: (at: Vec3) => number, secondsAgo = 0): number {
  const { liftedFor, step } = giant.footAgo(leg, secondsAgo);
  return liftedFor > 0 ? shedAmount(liftedFor, depthAt(giant.footfall(leg, step).at)) * (1 - giant.stands()) : 0;
}

export function sheddingFeet(giant: Giant, depthAt: (at: Vec3) => number, secondsAgo = 0): readonly SheddingFoot[] {
  return LEG_NAMES.map((leg) => ({
    leg,
    moments: Array.from({ length: SHED_WATER.moments }, (_, index) => {
      const ago = secondsAgo + index * SHED_WATER.momentSeconds;
      return { foot: giant.footAgo(leg, ago), amount: shedNow(giant, leg, depthAt, ago) };
    }),
  })).filter(({ moments }) => moments.some(({ amount }) => amount > 0));
}

export function packShedding(feet: readonly SheddingFoot[], target: Float32Array): Float32Array {
  target.fill(0);
  target[0] = feet.length;
  feet.slice(0, SHEDDING_FEET).forEach(({ leg, moments }, place) => moments.forEach(({ foot, amount }, index) => {
    const first = SHED_FLOATS.header + (place * SHED_WATER.moments + index) * SHED_FLOATS.moment;
    target.set([...foot.toe, amount + LEG_NAMES.indexOf(leg) * 2, ...foot.turn], first);
  }));
  return target;
}
