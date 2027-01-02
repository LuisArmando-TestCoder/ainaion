/** @central Which lamps light the ground round an eye. Of all lamps of a land only the nearest few are worth their cost, so `nearLamps` picks them afresh for every picture and lets each fade before it is dropped: with its distance, and sooner where more lamps crowd round than there is room for. What is left over is dark and ends the loop of the shader (near-lamps.wgsl.ts), so ground far from any lamp pays nothing. */
import { smoothstep } from '../math/smoothstep.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';

export const NEAR_LAMPS = { most: 6, seenWithin: 70, fadesFrom: 0.65, reach: 12, colour: [1, 0.64, 0.36], gain: 0.6, near: 0.12 } as const;

export interface StandingLamp {
  readonly at: Vec3;
  readonly power: number;
}

export function nearLamps(lamps: readonly StandingLamp[], eye: Vec3): readonly number[] {
  const { most, seenWithin, fadesFrom } = NEAR_LAMPS;
  const sorted = lamps.map((lamp) => ({ ...lamp, metres: distanceBetween(lamp.at, eye) })).filter(({ metres }) => metres < seenWithin).sort((one, other) => one.metres - other.metres);
  const gone = sorted[most]?.metres ?? seenWithin;
  const lit = sorted.slice(0, most).flatMap(({ at, power, metres }) => [...at, power * (1 - smoothstep(gone * fadesFrom, gone, metres))]);
  return [...lit, ...Array<number>(most * 4 - lit.length).fill(0)];
}
