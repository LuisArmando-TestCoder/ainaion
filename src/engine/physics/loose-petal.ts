/** @central The one petal that leaves the pink tree. It lives in the tree's own frame and is drawn towards wherever it is heading by a pull that never grows past its leash, so it floats at the same calm pace however far it has to go. Nothing it follows can carry it along: when the being jumps or runs, the petal stays behind for a moment and drifts after. On the way it rocks from side to side like any falling petal, and back in the crown it closes until it cannot be seen. */
import { smoothstep } from '../math/smoothstep.ts';
import { add, distanceBetween, length, mix, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { PetalShown } from '../world/petal.ts';

export const LOOSE_PETAL = {
  leash: 2.5,
  opensBy: 1.2,
  rocks: 0.3,
  dips: 0.09,
  rocksSeconds: 3.4,
  tilts: 1.1,
} as const;

export interface LoosePetal {
  readonly isHome: () => boolean;
  readonly setHome: (crown: Vec3) => void;
  readonly step: (toward: Vec3 | undefined, quickness: number, seconds: number) => void;
  readonly shown: (blend: number) => PetalShown;
}

const HOME_METRES = 0.05;

export function createLoosePetal(): LoosePetal {
  let home: Vec3 = [0, 0, 0];
  let place = home;
  let speed: Vec3 = [0, 0, 0];
  let beat = 0;
  const lookOf = (): PetalShown => {
    const open = smoothstep(0, LOOSE_PETAL.opensBy, distanceBetween(place, home));
    const rocking: Vec3 = [Math.sin(beat) * LOOSE_PETAL.rocks, Math.cos(2 * beat) * LOOSE_PETAL.dips, Math.sin(beat * 0.7) * LOOSE_PETAL.rocks];
    return { at: add(place, scale(rocking, open)), open, tilt: LOOSE_PETAL.tilts * Math.cos(beat) };
  };
  let [before, now] = [lookOf(), lookOf()];
  const isHome = (): boolean => distanceBetween(place, home) < HOME_METRES;
  return {
    isHome,
    setHome: (crown) => {
      [home, place, speed] = [crown, crown, [0, 0, 0]];
      [before, now] = [lookOf(), lookOf()];
    },
    step: (toward, quickness, seconds) => {
      const wanted = sub(toward ?? home, place);
      const pull = scale(wanted, Math.min(1, LOOSE_PETAL.leash / Math.max(length(wanted), 1e-6)) * quickness * quickness);
      speed = scale(add(speed, scale(pull, seconds)), 1 / (1 + 2 * quickness * seconds));
      place = add(place, scale(speed, seconds));
      beat += (seconds * 2 * Math.PI) / LOOSE_PETAL.rocksSeconds;
      [before, now] = [now, lookOf()];
    },
    shown: (blend) => ({ at: mix(before.at, now.at, blend), open: before.open + (now.open - before.open) * blend, tilt: before.tilt + (now.tilt - before.tilt) * blend }),
  };
}
