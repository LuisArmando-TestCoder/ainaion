/** @central How far the player has turned the planet by hand. Life's clock only runs forward; the sun's clock is life's clock plus this turn, so the hour can be dragged back and forth while everything alive goes on undisturbed. */
import type { Vec3 } from '../math/vec3.ts';
import { sunDirection } from './sky.ts';

export type SunAt = (lifeSeconds: number) => Vec3;

export interface PlanetTurn {
  readonly turnBy: (seconds: number) => void;
  readonly sunSeconds: (lifeSeconds: number) => number;
  readonly lifeSeconds: (sunSeconds: number) => number;
  readonly sunAt: SunAt;
}

export function createPlanetTurn(): PlanetTurn {
  let turned = 0;
  const sunSeconds = (lifeSeconds: number): number => lifeSeconds + turned;
  return {
    turnBy: (seconds) => {
      turned += seconds;
    },
    sunSeconds,
    lifeSeconds: (seconds) => seconds - turned,
    sunAt: (lifeSeconds) => sunDirection(sunSeconds(lifeSeconds)),
  };
}
