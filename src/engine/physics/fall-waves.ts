/** @central The waves that keep spreading from where falling water lands. A fall never stops, so it is no ring among rings but one steady source, and the card works out the whole train of waves from it: a fall costs one place in the ripples however long it falls. How long its waves are follows from the fall alone: the wider it is and the farther the water drops, the larger the lump of water that it pushes aside. Only the falls whose waves are largest from where the eye is are drawn, so a trickle nearby never hides a great fall. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { RiverFalling } from '../world/rivers/index.ts';
import { FALL_WAVES } from '../world/ripple-params.ts';
import type { Ripple } from './ripples.ts';

export type Pouring = Pick<RiverFalling, 'foot' | 'half' | 'drop'>;

const W = FALL_WAVES;

export const waveLengthOf = ({ half, drop }: Pick<Pouring, 'half' | 'drop'>): number => W.long * Math.cbrt(half) ** 2 * drop ** (1 / 6);

export function wavesOfFalls(falls: readonly Pouring[], eye: Vec3): readonly Ripple[] {
  return falls
    .map((fall) => ({ fall, size: waveLengthOf(fall), away: distanceBetween(fall.foot, eye) }))
    .filter(({ away }) => away < W.within)
    .sort((one, other) => other.size / (W.beside + other.away) - one.size / (W.beside + one.away))
    .slice(0, W.capacity)
    .map(({ fall: { foot, half }, size }): Ripple => ({ position: foot, born: 0, strength: 1, size, kind: 'fall', wide: half }));
}
