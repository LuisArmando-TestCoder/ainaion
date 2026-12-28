/** @central The shape of a waterfall, laid in layers that each do one thing. Water leaves a lip and falls as a flattened tube, so wide and thin that it is almost a line; where that line lands, white water spreads in waves that keep its shape. The shaders in techniques/falling-water.wgsl.ts paint the flow, the pool and both mists on this same shape. */
import { GRAVITY } from '../../gravity/pull.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import type { Vec3 } from '../../math/vec3.ts';
import type { Flat } from './stream.ts';

export interface Waterfall {
  readonly lip: Vec3;
  readonly outward: Flat;
  readonly half: number;
  readonly drop: number;
  readonly pushes: number;
  readonly thick: number;
}

export const FALLING = { gravity: GRAVITY, frays: 0.35, swells: 2.6, narrows: 0.1, rounding: 0.55 } as const;

export const fallTime = (fallen: number): number => Math.sqrt((2 * Math.max(0, fallen)) / FALLING.gravity);

export function tubePoint({ lip, outward: [ox, oz], half, drop, pushes, thick }: Waterfall, share: number, around: number): Vec3 {
  const fallen = drop * share * share;
  const angle = around * 2 * Math.PI;
  const soft = (value: number): number => Math.sign(value) * Math.abs(value) ** FALLING.rounding;
  const across = soft(Math.cos(angle)) * half * (1 - FALLING.narrows * share);
  const out = pushes * fallTime(fallen) + soft(Math.sin(angle)) * thick * (1 + FALLING.swells * share);
  return [lip[0] + ox * out - oz * across, lip[1] - fallen, lip[2] + oz * out + ox * across];
}

export function landingOf({ lip, outward: [ox, oz], half, drop, pushes }: Waterfall): readonly [Flat, Flat] {
  const out = pushes * fallTime(drop);
  const reach = half * (1 - FALLING.narrows) * 0.86;
  return [-1, 1].map((hand): Flat => [lip[0] + ox * out - oz * reach * hand, lip[2] + oz * out + ox * reach * hand]) as unknown as readonly [Flat, Flat];
}

export function toSegment([[ax, az], [bx, bz]]: readonly [Flat, Flat], x: number, z: number): number {
  const [lx, lz] = [bx - ax, bz - az];
  const share = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / Math.max(lx * lx + lz * lz, 1e-9)));
  return Math.hypot(x - ax - share * lx, z - az - share * lz);
}

export function softened(outline: readonly Flat[], times: number): readonly Flat[] {
  const once = (line: readonly Flat[]): readonly Flat[] => line.map(([x, z], index) => {
    const [before, after] = [line[(index + line.length - 1) % line.length]!, line[(index + 1) % line.length]!];
    return [(before[0] + 2 * x + after[0]) / 4, (before[1] + 2 * z + after[1]) / 4];
  });
  return Array.from({ length: times }).reduce<readonly Flat[]>(once, outline);
}

export const WATERSIDE = { white: 0.6, stones: [-0.5, 3.4], moss: [0.4, 7], ferns: [1.6, 10], trees: 7.5, sprayReach: 26, sprayWidens: 1.5 } as const;

export interface Waterside {
  readonly stones: number;
  readonly moss: number;
  readonly ferns: number;
  readonly trees: number;
}

const band = ([from, to]: readonly [number, number], at: number): number => smoothstep(from, from + (to - from) * 0.25, at) * (1 - smoothstep(from + (to - from) * 0.55, to, at));

export function watersideAt(toWater: number, toLandingLine: number): Waterside {
  const sprayed = 1 - smoothstep(0, WATERSIDE.sprayReach, toLandingLine);
  const dryness = toWater / (1 + WATERSIDE.sprayWidens * sprayed);
  return { stones: band(WATERSIDE.stones, dryness), moss: band(WATERSIDE.moss, dryness), ferns: band(WATERSIDE.ferns, dryness), trees: smoothstep(WATERSIDE.trees * 0.7, WATERSIDE.trees, toWater) };
}
