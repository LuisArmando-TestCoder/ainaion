/** @central One flowing field that shapes a wood. Its value is a stream function: water would run along its level lines, so two lines never cross and nothing ever piles up. A trail is one level line, litter and roots lie along it, and mist drifts by its curl. `parted` bends the lines around whatever stands in the way, as in curl noise (Bridson 2007): near an obstacle the value goes to the one at its middle, so no line enters it. `wakes` lays the turning eddies that peel off behind trunks. */
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';

export type Flat = readonly [x: number, z: number];
export type Stream = (x: number, z: number) => number;

export interface Obstacle {
  readonly at: Flat;
  readonly radius: number;
  readonly parts: number;
}

export interface Meander {
  readonly toward: Flat;
  readonly metres: number;
  readonly swing: number;
  readonly seed: number;
}

export const STREAM = { probe: 0.02, wakeEddies: 5, wakeSpacing: 2.6, wakeAside: 0.7 } as const;

export function meandering({ toward: [ax, az], metres, swing, seed }: Meander): Stream {
  return (x, z) => z * ax - x * az + swing * metres * gradientNoise3(x / metres, 0.5, z / metres, seed);
}

export function parted(stream: Stream, obstacles: readonly Obstacle[]): Stream {
  const held = obstacles.map((obstacle) => ({ ...obstacle, value: stream(...obstacle.at) }));
  return (x, z) => held.reduce((flow, { at, radius, parts, value }) => {
    const free = smoothstep(radius, radius + parts, Math.hypot(x - at[0], z - at[1]));
    return value + (flow - value) * free;
  }, stream(x, z));
}

export function curlOf(stream: Stream): (x: number, z: number) => Flat {
  const { probe } = STREAM;
  return (x, z) => [(stream(x, z - probe) - stream(x, z + probe)) / (-2 * probe), (stream(x + probe, z) - stream(x - probe, z)) / (-2 * probe)];
}

export function wakes(obstacles: readonly Obstacle[], [ax, az]: Flat, strength: number): Stream {
  const { wakeEddies, wakeSpacing, wakeAside } = STREAM;
  const eddies = obstacles.flatMap(({ at: [x, z], radius }) => Array.from({ length: wakeEddies }, (_, index) => {
    const [behind, hand] = [radius * (1.6 + index * wakeSpacing), index % 2 ? -1 : 1];
    const aside = hand * radius * wakeAside;
    return { x: x + ax * behind - az * aside, z: z + az * behind + ax * aside, wide: radius * (0.8 + 0.25 * index), turns: hand * strength * radius * 0.72 ** index };
  }));
  return (x, z) => eddies.reduce((sum, eddy) => sum + eddy.turns * Math.exp(-((x - eddy.x) ** 2 + (z - eddy.z) ** 2) / eddy.wide ** 2), 0);
}
