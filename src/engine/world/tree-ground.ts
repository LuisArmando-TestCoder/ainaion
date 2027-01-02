/** @central How a meadow tree fits the slope it stands on. A tree is grown for level ground and stands upright on any; its low wood is laid along the slope of the ground round it, and its boughs and crown rise over a bank they would else grow into. Where the land beside it climbs higher than its boughs can rise, no tree grows (`growsIntoBank`). `lies` is the rise of the ground for each metre ahead and aside. The giants, whose roots run much farther, walk the ground step by step instead (roots/ground-lay.ts). The rule is written in numbers and, in TREE_GROUND_WGSL, for the shaders. */
import type { Lifted } from '../math/parts-seen.ts';
import type { Slope } from './rooted.ts';
import type { Vec3 } from '../math/vec3.ts';
import { smoothstep } from './noise.ts';
import { FULL_TURN } from './turns.ts';

export const TREE_GROUND = { measured: 2.4, folds: { full: 0.7, none: 2 }, keepsOver: 0.9, bearings: 8 } as const;

const { folds: { full, none }, keepsOver } = TREE_GROUND;

export function slopeRound(heightAt: (ahead: number, aside: number) => number): Slope {
  const { measured } = TREE_GROUND;
  return [(heightAt(measured, 0) - heightAt(-measured, 0)) / (2 * measured), (heightAt(0, measured) - heightAt(0, -measured)) / (2 * measured)];
}

export function liftOn([ahead, aside]: Slope, [x, y, z]: Vec3): number {
  const ground = ahead * x + aside * z;
  const folds = 1 - smoothstep(full, none, y);
  return Math.max(0, ground + keepsOver - y) * (1 - folds) + ground * folds;
}

export const liftedOn = ([ahead, aside]: Slope, size: number): Lifted => ({ middle: [x, y, z], reach }) => {
  const [low, high] = [(y - reach) * size, (y + reach) * size];
  const [ground, across] = [(ahead * x + aside * z) * size, Math.hypot(ahead, aside) * reach * size];
  const over = Math.max(0, ground + across + keepsOver - Math.max(low, full));
  if (low >= none) return [0, over];
  const [least, most] = [ground - across, ground + across];
  return high <= full ? [least, most] : [Math.min(0, least), Math.max(over, most)];
};

export interface Boughs {
  readonly out: number;
  readonly over: number;
}

export function growsIntoBank(heightAt: (ahead: number, aside: number) => number, lies: Slope, { out, over }: Boughs): boolean {
  return Array.from({ length: TREE_GROUND.bearings }, (_, index) => (index / TREE_GROUND.bearings) * FULL_TURN).some((bearing) => {
    const [ahead, aside] = [out * Math.cos(bearing), out * Math.sin(bearing)];
    return heightAt(ahead, aside) > over + liftOn(lies, [ahead, over, aside]);
  });
}

const f = (value: number): string => value.toFixed(5);

export const TREE_GROUND_WGSL = `
fn liftOn(lies: vec2f, spot: vec3f) -> f32 {
  let ground = dot(lies, spot.xz);
  let folds = 1.0 - smoothstep(${f(full)}, ${f(none)}, spot.y);
  return mix(max(0.0, ground + ${f(keepsOver)} - spot.y), ground, folds);
}
`;
