/** @central What a thing floats on. Nothing here simulates water: whoever floats asks the one field of the water how high it stands where the thing is and how it runs there, and moves by that. Still water answers nothing, and the thing keeps its height; a river with the level, the speed and the way of its nearest reach. `carriedAt` reads the field at both ends of a hull, so a current that is faster on one side also turns it. `restingOn` lays a hull on dry ground as it would lie there. */
import { add, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { Ground } from './walker.ts';

export const FLOATING = { probes: 1.5, turnsOver: 3, still: 0.03, sinks: 9.8, splash: 0.35 } as const;

export interface FloatingWater {
  readonly radius: number;
  readonly runs: Vec3;
}

export interface FloatWorld {
  readonly groundAt: (position: Vec3) => Ground;
  readonly waterAt: (position: Vec3) => FloatingWater | undefined;
}

const NO_RUN: Vec3 = [0, 0, 0];

export const stillWorld = (ground: Ground): FloatWorld => ({ groundAt: () => ground, waterAt: () => undefined });

export const flowingWorld = (groundAt: FloatWorld['groundAt']): FloatWorld => ({ groundAt, waterAt: (position) => groundAt(position).flowAt?.(position) });

export interface Carried {
  readonly radius: number;
  readonly runs: Vec3;
  readonly turns: number;
}

export interface Floating {
  readonly radius: number;
  readonly up: Vec3;
  readonly bow: Vec3;
  readonly port: Vec3;
}

export function carriedAt(waterAt: FloatWorld['waterAt'], { radius, up, bow, port }: Floating): Carried {
  const { probes, turnsOver } = FLOATING;
  const middle = scale(up, radius);
  const runsAt = (along: number): Vec3 => waterAt(add(middle, scale(bow, along)))?.runs ?? NO_RUN;
  const [ahead, astern] = [runsAt(probes), runsAt(-probes)];
  return {
    radius: waterAt(middle)?.radius ?? radius,
    runs: scale(add(ahead, astern), 0.5),
    turns: (dot(ahead, port) - dot(astern, port)) / turnsOver,
  };
}

export interface Resting {
  readonly rises: number;
  readonly pitch: number;
}

export function restingOn(ground: Ground, { radius, up, bow, draft }: { readonly radius: number; readonly up: Vec3; readonly bow: Vec3; readonly draft: number }): Resting {
  const { probes } = FLOATING;
  const keelAt = (along: number): number => Math.max(0, ground.under(normalize(add(scale(up, radius), scale(bow, along)))).radius + draft - radius);
  const [ahead, astern] = [keelAt(probes), keelAt(-probes)];
  return { rises: (ahead + astern) / 2, pitch: Math.atan2(ahead - astern, 2 * probes) };
}
