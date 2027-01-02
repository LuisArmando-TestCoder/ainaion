/** @central Where something below comes up to the surface of quiet water and leaves a ring. It happens only for somebody who has become still (life/stillness.ts), and the stiller they are the more often and the nearer. It knows no lake: it asks how high the water stands over its bed at a spot in view, passes over what is too shallow, and lays the ring on the water of that very spot, since a lake lies higher than the sea. Everything follows from a count, so a replay sees the same rings. RISES holds how far off they are, how wide the view is they keep to and how long they wait. */
import type { Restore } from '../math/restore.ts';
import { add, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { StandingWater } from './water-over.ts';
import { createRng } from '../rng/rng.ts';

export const RISES = {
  from: 0.12,
  waits: { restless: 16, still: 5, strays: 0.6 },
  metres: { restless: [22, 46], still: [5, 26] },
  halfView: 1.05,
  shallowest: 0.45,
  strength: [0.16, 0.5],
  seed: 7411,
} as const;

export interface Rise {
  readonly at: Vec3;
  readonly deep: number;
  readonly strength: number;
}

export interface Watching {
  readonly position: Vec3;
  readonly forward: Vec3;
}

export interface Rises {
  readonly step: (who: Watching, stillness: number, seconds: number) => Rise | null;
  readonly keep: () => Restore;
}

const between = (low: number, high: number, share: number): number => low + (high - low) * share;

export function createRises(waterAt: (at: Vec3) => StandingWater | undefined): Rises {
  let [count, waits] = [0, RISES.waits.still as number];

  const riseBefore = ({ position, forward }: Watching, stillness: number): Rise | null => {
    const draw = createRng(RISES.seed + count);
    const { restless, still } = RISES.metres;
    const metres = between(between(restless[0], still[0], stillness), between(restless[1], still[1], stillness), draw());
    const turn = between(-RISES.halfView, RISES.halfView, draw());
    const aside = cross(normalize(position), forward);
    const at = add(position, scale(add(scale(forward, Math.cos(turn)), scale(aside, Math.sin(turn))), metres));
    const water = waterAt(at);
    return !water || water.deep < RISES.shallowest ? null : { at: scale(normalize(at), water.radius), deep: water.deep, strength: between(...RISES.strength, draw()) };
  };

  return {
    step: (who, stillness, seconds) => {
      if (stillness < RISES.from) return null;
      waits -= seconds;
      if (waits > 0) return null;
      count += 1;
      const { restless, still, strays } = RISES.waits;
      waits = between(restless, still, stillness) * between(1 - strays, 1 + strays, createRng(RISES.seed * 3 + count)());
      return riseBefore(who, stillness);
    },
    keep: () => {
      const kept = { count, waits };
      return () => {
        ({ count, waits } = kept);
      };
    },
  };
}
