/** @central The fences and the log steps of the trails over the coloured ranges as hands and feet meet them: the very sticks that are drawn (mountain-works.ts), felt in the frame of their range and made when somebody first comes near. */
import { dot, length, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Tally } from '../mappings/collision/index.ts';
import { localIn } from '../world/bridges/bridge-ground.ts';
import { SIERRA_TRAIL, type SierraTrail } from '../world/sierra-trails.ts';
import { PLANET } from '../world/terrain-params.ts';
import { feltWorks } from './felt-works.ts';
import type { StoneFlesh } from './felt-walls.ts';
import { trailWorks } from './mountain-works.ts';

const ENDS_WITHIN = SIERRA_TRAIL.startsAt + 4;

export function createTrailFlesh(trails: readonly SierraTrail[], tally?: Tally): StoneFlesh {
  const works = trails.map((trail) => ({ ...trail.sierra, foot: scale(trail.sierra.up, PLANET.radius), felt: feltWorks(() => trailWorks(trail), tally) }));
  const metresAway = (at: Vec3, { foot, up }: (typeof works)[number]): number => {
    const away = sub(at, foot);
    return length(sub(away, scale(up, dot(away, up)))) - ENDS_WITHIN;
  };
  return {
    outside: (at, within) => works.reduce((least, work) => {
      const away = metresAway(at, work);
      return away > Math.min(least, within) ? Math.min(least, away) : Math.min(least, work.felt.outside(localIn(work, at), Math.min(least, within)));
    }, Infinity),
  };
}
