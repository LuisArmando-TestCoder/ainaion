/** @central Finds where the caves open on the land: level, dry, empty ground a walk away from home, with the mouth turned toward home so that whoever sets out from there sees the dark opening. */
import { cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { PLANET } from '../terrain-params.ts';
import { CAVE_MOUTH } from './cave-mouth.ts';
import type { CaveMouthSite } from './cave-space.ts';

export const CAVE_SITE = { nearest: 120, farthest: 300, everyMetres: 15, bearings: 40, probes: [4, 8, 13], spokes: 8, aboveSea: 2.5, unevenMost: 0.8, distanceCosts: 0.0015, sill: { aside: 2.6, out: [-2.6, -1.3, 0, 0.8], above: 0.04 } } as const;

export interface SiteLand {
  readonly radiusAt: (direction: Vec3) => number;
  readonly sea: number;
  readonly isFree: (direction: Vec3, metres: number) => boolean;
}

const away = (up: Vec3, along: Vec3, metres: number): Vec3 => {
  const angle = metres / PLANET.radius;
  return normalize([0, 1, 2].map((axis) => up[axis]! * Math.cos(angle) + along[axis]! * Math.sin(angle)) as unknown as Vec3);
};

function unevenness(up: Vec3, { radiusAt, sea }: SiteLand): number {
  const middle = radiusAt(up);
  if (middle < sea + CAVE_SITE.aboveSea) return Infinity;
  const right = normalize(tangentPart(Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], up));
  const ahead = cross(up, right);
  let worst = 0;
  for (const metres of CAVE_SITE.probes) {
    for (let spoke = 0; spoke < CAVE_SITE.spokes; spoke++) {
      const turn = (spoke / CAVE_SITE.spokes) * 2 * Math.PI;
      const along: Vec3 = [0, 1, 2].map((axis) => right[axis]! * Math.cos(turn) + ahead[axis]! * Math.sin(turn)) as unknown as Vec3;
      worst = Math.max(worst, (Math.abs(radiusAt(away(up, along, metres)) - middle) * 6) / metres);
    }
  }
  return worst;
}

export function caveSiteNear(home: Vec3, land: SiteLand): CaveMouthSite {
  const start = normalize(home);
  const right = normalize(tangentPart(Math.abs(start[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], start));
  const ahead = cross(start, right);
  let best: { readonly up: Vec3; readonly cost: number } | undefined;
  const look = (mostUneven: number): void => {
    for (let metres: number = CAVE_SITE.nearest; metres <= CAVE_SITE.farthest; metres += CAVE_SITE.everyMetres) {
      for (let bearing = 0; bearing < CAVE_SITE.bearings; bearing++) {
        const turn = (bearing / CAVE_SITE.bearings) * 2 * Math.PI;
        const up = away(start, [0, 1, 2].map((axis) => right[axis]! * Math.cos(turn) + ahead[axis]! * Math.sin(turn)) as unknown as Vec3, metres);
        if (!land.isFree(up, CAVE_MOUTH.clears)) continue;
        const uneven = unevenness(up, land);
        const cost = uneven + metres * CAVE_SITE.distanceCosts;
        if (uneven < mostUneven && (!best || cost < best.cost)) best = { up, cost };
      }
    }
  };
  look(CAVE_SITE.unevenMost);
  if (!best) look(Infinity);
  const up = best?.up ?? away(start, right, CAVE_SITE.nearest);
  const inward = normalize(tangentPart(sub(up, scale(start, dot(up, start))), up));
  const across = cross(up, inward);
  const { aside, out } = CAVE_SITE.sill;
  const sill = [-aside, 0, aside].flatMap((x) => out.map((z) => land.radiusAt(normalize([0, 1, 2].map((axis) => up[axis]! * PLANET.radius + across[axis]! * x + inward[axis]! * z) as unknown as Vec3))));
  return { foot: scale(up, Math.max(...sill) + CAVE_SITE.sill.above), inward };
}
