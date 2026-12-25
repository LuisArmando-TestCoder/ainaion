/** @central How far the player has turned the planet by hand. The sun's clock is life's clock plus this turn, so the hour can be dragged to any time of the day while everything alive keeps a clock of its own. */
import type { Vec3 } from '../math/vec3.ts';
import { sunDirection } from './sky.ts';

export type SunAt = (lifeSeconds: number) => Vec3;

export interface PlanetTurn {
  readonly face: (sunSeconds: number, lifeSeconds: number) => void;
  readonly sunSeconds: (lifeSeconds: number) => number;
  readonly lifeSeconds: (sunSeconds: number) => number;
  readonly sunAt: SunAt;
}

export function createPlanetTurn(): PlanetTurn {
  let turned = 0;
  const sunSeconds = (lifeSeconds: number): number => lifeSeconds + turned;
  return {
    face: (wanted, lifeSeconds) => {
      turned = wanted - lifeSeconds;
    },
    sunSeconds,
    lifeSeconds: (seconds) => seconds - turned,
    sunAt: (lifeSeconds) => sunDirection(sunSeconds(lifeSeconds)),
  };
}
