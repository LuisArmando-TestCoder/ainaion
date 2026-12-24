/** @central The glowing butterflies of the night, as the world knows them: how many fly together, the red they glow, and the round over open land that each flock drifts. The rounds start from an even net over the whole planet, so flocks are met anywhere, not only where something is built. All of it follows from the world seed. How they fly is life/nightwings. */
import { createNet } from '../math/even-net.ts';
import { add, anyPerpendicular, cross, distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { type Colour, linearOf } from './colour.ts';
import { GARDENS, gardenSites } from './garden-sites.ts';
import { hash3, smoothstep } from './noise.ts';
import { midnightSun } from './sky.ts';
import { PLANET } from './terrain-params.ts';

export const NIGHTWINGS = {
  each: 86,
  netSplits: 2,
  share: 0.5,
  visits: 2,
  strays: 26,
  offGardens: 6,
  fullBelowSun: -0.1,
  showsBelowSun: 0.05,
  darkBelowSun: -0.45,
} as const;

export const NIGHTWING_PAINT = { heart: '#ff0512', rim: '#ff2a1c' } as const;

export interface NightwingRound {
  readonly id: number;
  readonly stops: readonly Vec3[];
  readonly phase: number;
}

const SALT = { flock: 260, stray: 261, visit: 262, phase: 263 } as const;
const NEIGHBOURS = 6;
const unitOf = (hash: number): number => (hash >>> 8) / 0x1000000;

export function nightwingLight(sunElevation: number): number {
  return 1 - smoothstep(NIGHTWINGS.fullBelowSun, NIGHTWINGS.showsBelowSun, sunElevation);
}

export const nightwingColours = (): { readonly heart: Colour; readonly rim: Colour } => ({ heart: linearOf(NIGHTWING_PAINT.heart), rim: linearOf(NIGHTWING_PAINT.rim) });

export const hasDarkNights = (up: Vec3): boolean => midnightSun(up) < NIGHTWINGS.darkBelowSun;

export function nightwingRounds(seed: number): readonly NightwingRound[] {
  const roll = (salt: number, id: number, index: number): number => unitOf(hash3(id, index, salt, seed));
  const gardens = gardenSites(seed);
  const keepsOff = GARDENS.radius + NIGHTWINGS.offGardens;
  const offGardens = (place: Vec3): Vec3 => {
    const garden = gardens.find(({ centre }) => distanceBetween(scale(normalize(centre), PLANET.radius), place) < keepsOff);
    if (!garden) return place;
    const middle = scale(normalize(garden.centre), PLANET.radius);
    return add(middle, scale(normalize(add(place, scale(middle, -1))), keepsOff));
  };
  const places = createNet(NIGHTWINGS.netSplits).places.map((up, id) => {
    const east = anyPerpendicular(up);
    const turn = roll(SALT.stray, id, 0) * 2 * Math.PI;
    const far = roll(SALT.stray, id, 1) * NIGHTWINGS.strays;
    return offGardens(scale(normalize(add(scale(up, PLANET.radius), add(scale(east, Math.cos(turn) * far), scale(cross(up, east), Math.sin(turn) * far)))), PLANET.radius));
  });
  return places.flatMap((home, id) => {
    if (roll(SALT.flock, id, 0) >= NIGHTWINGS.share) return [];
    const visited = places
      .filter((place) => place !== home)
      .sort((a, b) => distanceBetween(a, home) - distanceBetween(b, home))
      .slice(0, NEIGHBOURS)
      .map((place, index) => ({ place, wanted: roll(SALT.visit, id, index) }))
      .sort((a, b) => a.wanted - b.wanted)
      .slice(0, NIGHTWINGS.visits)
      .map(({ place }) => place);
    return [{ id, stops: [home, ...visited, home], phase: roll(SALT.phase, id, 0) }];
  });
}
