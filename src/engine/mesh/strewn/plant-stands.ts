/** @central Which of the offered spots a plant takes. It grows where there is light or damp, in stands that thin out between each other, and stays small where it has little of both. It knows no plant and no place. */
import { smoothstep } from '../../math/smoothstep.ts';
import { diceOf } from '../../world/dice.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import type { Candidate } from '../../world/placement-rules.ts';
import type { MeshSpot } from './mesh-spots.ts';

export interface Stands {
  readonly metres: number;
  readonly from: number;
  readonly to: number;
  readonly noise: number;
}

export interface StandingPlant {
  readonly seed: number;
  readonly sizes: readonly [number, number];
  readonly stands: number;
}

export function* standSpots({ metres, from, to, noise }: Stands, { seed, sizes, stands }: StandingPlant, spots: Iterable<MeshSpot>): Generator<Candidate> {
  const dice = diceOf(seed, 5);
  for (const { at, on } of spots) {
    const stand = smoothstep(from, to, gradientNoise3(at[0] / metres, at[1] / metres, at[2] / metres, noise + seed));
    const grows = Math.min(1, on.light + on.wet) * (1 - stands + stands * stand);
    const size = (sizes[0] + (sizes[1] - sizes[0]) * dice()) * (0.6 + 0.4 * grows);
    if (dice() <= grows) yield { spot: at, ground: on, size };
  }
}
