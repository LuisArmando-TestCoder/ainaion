/** @central How running water carries whoever is in it. The one field of the water, `flowAt` of the ground, tells how fast it runs there and which way, and a body gives in to it by how deep it stands: not at all to the knee, more and more to the waist, and wholly once it swims, just as a boat does. `drawnAlong` eases a body into that run and out of it, `carriedOn` moves it, and never into a wall. `heldBeside` is the hand on a boat: the boat is slowed to the pace of whoever takes hold of it, so a wader stops it and a swimmer floats along with it, and a boat that lies fast holds the swimmer. */
import { smoothstep } from '../math/smoothstep.ts';
import { add, length, mix, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { FloatingWater } from './floating.ts';

export const DRIFTING = { liftsFrom: 0.55, liftedAt: 1, givesIn: 1.6, lets: 4, grips: 7, still: 0.002, room: 0.25 } as const;

export const NO_DRIFT: Vec3 = [0, 0, 0];

export interface Adrift {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly drift: Vec3;
  readonly grounded: boolean;
  readonly wading: number;
}

export interface Bed {
  readonly under: (direction: Vec3) => { readonly radius: number };
  readonly flowAt?: (position: Vec3) => FloatingWater | undefined;
}

const nearing = (perSecond: number, seconds: number): number => 1 - Math.exp(-perSecond * seconds);

export function pullOf(wading: number, position: Vec3, flowAt: Bed['flowAt']): Vec3 {
  const lifted = smoothstep(DRIFTING.liftsFrom, DRIFTING.liftedAt, wading);
  const runs = lifted > 0 ? flowAt?.(position)?.runs : undefined;
  return runs ? scale(runs, lifted) : NO_DRIFT;
}

export function drawnAlong({ position, drift, grounded, wading }: Adrift, { flowAt }: Bed, seconds: number): Vec3 {
  if (!grounded) return drift;
  const pull = pullOf(wading, position, flowAt);
  const share = nearing(pull === NO_DRIFT ? DRIFTING.lets : DRIFTING.givesIn, seconds);
  const next = mix(drift, pull, share);
  return length(next) < DRIFTING.still ? NO_DRIFT : next;
}

export function carriedOn<Body extends Adrift>(body: Body, bed: Bed, highestStep: number, seconds: number): Body {
  const drift = drawnAlong(body, bed, seconds);
  if (length(drift) < DRIFTING.still) return body.drift === NO_DRIFT ? body : { ...body, drift: NO_DRIFT };
  const height = length(body.position);
  const past = (metres: number): Vec3 => normalize(add(body.position, scale(drift, seconds + metres / length(drift))));
  if (bed.under(past(DRIFTING.room)).radius > height + highestStep) return { ...body, drift: NO_DRIFT };
  const up = past(0);
  const floor = bed.under(up).radius;
  const keepsFooting = body.grounded && height - floor <= highestStep;
  return { ...body, drift: tangentPart(drift, up), position: scale(up, keepsFooting ? floor : Math.max(floor, height)), forward: normalize(tangentPart(body.forward, up)) };
}

export interface Hulled {
  readonly velocity: Vec3;
  readonly yawRate: number;
}

export function heldBeside<Hull extends Hulled>(hull: Hull, hand: Vec3, seconds: number): Hull {
  const share = nearing(DRIFTING.grips, seconds);
  return { ...hull, velocity: mix(hull.velocity, hand, share), yawRate: hull.yawRate * (1 - share) };
}
