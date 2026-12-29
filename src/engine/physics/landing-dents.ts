/** @central The dent a hard landing leaves. The ground gives way under him: it sinks a little, and on a slope what stands too high is pushed to where it is too low, so that he comes to rest on ground more level than he found. How much follows from the shock and from how soft that very mix of ground is, so rock keeps its shape and snow gives most. The dent is a print like a giant's (world/giant-print.ts), so feet, grass, light and shadow all follow it, and it fills in slowly. */
import { smoothstep } from '../math/smoothstep.ts';
import { add, anyPerpendicular, cross, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { GIANT_PRINT, type GiantPrint } from '../world/giant-print.ts';
import { printResponse, sharesIn, type GroundMix } from '../world/ground-kind.ts';
import { TOUCHDOWN_MARKS, type Touchdown } from './touchdowns.ts';
import { fadedBy } from './trodden.ts';

export const LANDING_DENT = {
  fromShock: 0.04,
  fullShock: 0.3,
  size: 20,
  depth: 0.06,
  softest: 1.5,
  levels: 0.65,
  steepest: 0.7,
  slopeOver: 0.5,
  sinksIn: 0.12,
  fillSeconds: 160,
  onGroundWithin: 0.4,
} as const;

export type SurfaceAt = (direction: Vec3) => number;

const yieldOf = (ground: GroundMix, part: 'depth' | 'rim'): number => sharesIn(ground).reduce((sum, [kind, share]) => sum + share * printResponse(kind)[part], 0);

export function dentOf({ at, shock, ground }: Touchdown, surfaceAt: SurfaceAt): GiantPrint | null {
  const { fromShock, fullShock, size, depth, softest, levels, steepest, slopeOver, onGroundWithin } = LANDING_DENT;
  const softness = Math.min(softest, yieldOf(ground, 'depth'));
  const force = smoothstep(fromShock, fullShock, shock) * softness;
  const up = normalize(at);
  const radius = surfaceAt(up);
  if (force === 0 || Math.abs(length(at) - radius) > onGroundWithin) return null;
  const forward = normalize(anyPerpendicular(up));
  const right = cross(forward, up);
  const heightBeside = (axis: Vec3, metres: number): number => surfaceAt(normalize(add(at, scale(axis, metres))));
  const gives = levels * Math.min(1, force);
  const climbs = (axis: Vec3): number => gives * Math.max(-steepest, Math.min(steepest, (heightBeside(axis, slopeOver) - heightBeside(axis, -slopeOver)) / (2 * slopeOver)));
  return { at: add(scale(up, radius), scale(forward, GIANT_PRINT.centreBehind * size)), forward, sole: 'landing', height: size, depth: depth * force, rim: yieldOf(ground, 'rim'), levels: [climbs(right), climbs(forward)] };
}

export function dentStrength(age: number): number {
  const { sinksIn, fillSeconds } = LANDING_DENT;
  return smoothstep(0, sinksIn, age) * Math.exp(-Math.max(0, age) / fillSeconds) * Math.max(0, 1 - age / TOUCHDOWN_MARKS.keptFor);
}

export function createLandingDents(surfaceAt: SurfaceAt): (touchdowns: readonly Touchdown[], seconds: number) => readonly GiantPrint[] {
  const known = new WeakMap<Touchdown, GiantPrint | null>();
  const dentFor = (touchdown: Touchdown): GiantPrint | null => {
    if (!known.has(touchdown)) known.set(touchdown, dentOf(touchdown, surfaceAt));
    return known.get(touchdown)!;
  };
  return (touchdowns, seconds) =>
    touchdowns.flatMap((touchdown) => {
      const dent = dentFor(touchdown);
      return dent ? [{ ...dent, ...fadedBy(dent, dentStrength(seconds - touchdown.since)) }] : [];
    });
}
