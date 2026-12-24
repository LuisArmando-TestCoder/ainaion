/** @central The glowing butterflies of the night, as the world knows them: which gardens hold a flock, the red it glows, and the leaf, flower or stone each butterfly keeps to. Most sleep there; the rest dance in the air above it, higher than any lamp or gate, so a garden with a flock is seen from afar. All of it follows from the world seed, so a garden keeps its flock. How they fly is life/nightwings. */
import { add, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { type Colour, linearOf } from './colour.ts';
import { gardenGround, type GardenGround } from './garden.ts';
import { GARDENS, gardenSites, type GardenSite } from './garden-sites.ts';
import { liesInWater } from './ground.ts';
import { hash3, smoothstep } from './noise.ts';
import { midnightSun } from './sky.ts';

export const NIGHTWINGS = {
  share: 0.6,
  each: 600,
  gatherings: 9,
  gatheringMetres: 2.6,
  gatheringsWithin: 0.8,
  keepsInside: 1.6,
  visits: 2,
  danceShare: 0.6,
  dances: [5, 12],
  danceDips: 0.14,
  danceWidth: 3,
  danceWidensFrom: 4,
  fullBelowSun: -0.1,
  showsBelowSun: 0.05,
  darkBelowSun: -0.45,
} as const;

export const NIGHTWING_PERCH_HEIGHTS = { lawn: [0.12, 0.26], bed: [0.24, 0.5], path: [0.03, 0.05] } as const;

export const NIGHTWING_PAINT = { heart: '#ff0512', rim: '#ff2a1c' } as const;

export interface NightwingGarden {
  readonly site: GardenSite;
  readonly up: Vec3;
}

export interface Perch {
  readonly at: Vec3;
  readonly ahead: Vec3;
  readonly dances: number;
}

const SALT = { flock: 260, gathering: 262, place: 263, turn: 264, dance: 265 } as const;
const MOST_TRIES = 24;
const unitOf = (hash: number): number => (hash >>> 8) / 0x1000000;

export function nightwingLight(sunElevation: number): number {
  return 1 - smoothstep(NIGHTWINGS.fullBelowSun, NIGHTWINGS.showsBelowSun, sunElevation);
}

export const nightwingColours = (): { readonly heart: Colour; readonly rim: Colour } => ({ heart: linearOf(NIGHTWING_PAINT.heart), rim: linearOf(NIGHTWING_PAINT.rim) });

export function nightwingGardens(seed: number): readonly NightwingGarden[] {
  return gardenSites(seed)
    .filter((site) => !liesInWater(site, seed) && unitOf(hash3(site.id, SALT.flock, 0, seed)) < NIGHTWINGS.share)
    .map((site) => ({ site, up: normalize(site.centre) }));
}

export function nightwingStops(garden: NightwingGarden, gardens: readonly NightwingGarden[]): readonly Vec3[] {
  const visited = gardens
    .filter(({ site }) => site.id !== garden.site.id)
    .sort((a, b) => dot(b.up, garden.up) - dot(a.up, garden.up))
    .slice(0, NIGHTWINGS.visits)
    .map(({ site }) => site.centre);
  return [garden.site.centre, ...visited, garden.site.centre];
}

export const hasDarkNights = (up: Vec3): boolean => midnightSun(up) < NIGHTWINGS.darkBelowSun;

const isPerchable = (ground: GardenGround): ground is keyof typeof NIGHTWING_PERCH_HEIGHTS => ground in NIGHTWING_PERCH_HEIGHTS;

function onDisc(turn: number, share: number, reach: number): readonly [number, number] {
  const far = Math.sqrt(share) * reach;
  return [Math.cos(turn * 2 * Math.PI) * far, Math.sin(turn * 2 * Math.PI) * far];
}

export function nightwingPerches({ site }: NightwingGarden, groundRadius: (up: Vec3) => number, count: number = NIGHTWINGS.each): readonly Perch[] {
  const roll = (salt: number, index: number, tried: number): number => unitOf(hash3(index, tried, salt, site.id));
  const onSite = (x: number, y: number): Vec3 => add(scale(site.east, x), scale(site.north, y));
  const reach = GARDENS.radius - NIGHTWINGS.keepsInside;
  const perchOf = (index: number): Perch | undefined => {
    const gathering = index % NIGHTWINGS.gatherings;
    const [middleX, middleY] = onDisc(roll(SALT.gathering, gathering, 0), roll(SALT.gathering, gathering, 1), reach * NIGHTWINGS.gatheringsWithin);
    for (let tried = 0; tried < MOST_TRIES; tried++) {
      const strays = 1 + tried / 4;
      const [x, y] = onDisc(roll(SALT.place, index, tried * 2), roll(SALT.place, index, tried * 2 + 1) ** 2, NIGHTWINGS.gatheringMetres * strays);
      const [atX, atY] = [middleX + x, middleY + y];
      const { ground } = gardenGround(atX, atY, site.id);
      if (!isPerchable(ground) || Math.hypot(atX, atY) > reach) continue;
      const [lowest, highest] = NIGHTWING_PERCH_HEIGHTS[ground];
      const up = normalize(add(site.centre, onSite(atX, atY)));
      const turn = roll(SALT.turn, index, 0) * 2 * Math.PI;
      const [least, most] = NIGHTWINGS.dances;
      const isDancer = roll(SALT.dance, index, 0) < NIGHTWINGS.danceShare;
      return { dances: isDancer ? least + (most - least) * roll(SALT.dance, index, 1) : 0, at: scale(up, groundRadius(up) + lowest + (highest - lowest) * roll(SALT.turn, index, 1)), ahead: onSite(Math.cos(turn), Math.sin(turn)) };
    }
    return undefined;
  };
  return Array.from({ length: count }, (_, index) => perchOf(index)).filter((perch) => perch !== undefined);
}
