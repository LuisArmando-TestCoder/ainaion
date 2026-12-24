/** @central The glowing butterflies of the night, as the world knows them: which gardens hold a flock, what colour each flock glows, and the leaf, flower or stone where every butterfly sleeps. All of it follows from the world seed, so a garden keeps its flock and its colour. How they fly is life/butterflies. */
import { add, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { type Colour, linearOf } from './colour.ts';
import { gardenGround, type GardenGround } from './garden.ts';
import { GARDENS, gardenSites, type GardenSite } from './garden-sites.ts';
import { liesInWater } from './ground.ts';
import { hash3, smoothstep } from './noise.ts';
import { midnightSun } from './sky.ts';

export const BUTTERFLIES = {
  share: 0.6,
  each: 600,
  gatherings: 9,
  gatheringMetres: 2.6,
  gatheringsWithin: 0.8,
  keepsInside: 1.6,
  fullBelowSun: -0.1,
  showsBelowSun: 0.05,
  darkBelowSun: -0.45,
} as const;

export const BUTTERFLY_PERCH_HEIGHTS = { lawn: [0.12, 0.26], bed: [0.24, 0.5], path: [0.03, 0.05] } as const;

export const BUTTERFLY_PAINTS = {
  lagoon: { heart: '#1f7bff', rim: '#7df9ff' },
  orchid: { heart: '#8a2bff', rim: '#ff8af2' },
  ember: { heart: '#ff4a1c', rim: '#ffd27a' },
  fern: { heart: '#0fae6a', rim: '#d6ff8a' },
  rose: { heart: '#ff2f7e', rim: '#ffc2d6' },
  moon: { heart: '#5f86ff', rim: '#f4f1ff' },
} as const;

export type ButterflyPaint = keyof typeof BUTTERFLY_PAINTS;
export const BUTTERFLY_PAINT_NAMES = Object.keys(BUTTERFLY_PAINTS) as readonly ButterflyPaint[];

export interface ButterflyGarden {
  readonly site: GardenSite;
  readonly up: Vec3;
  readonly paint: number;
}

export interface Perch {
  readonly at: Vec3;
  readonly ahead: Vec3;
}

const SALT = { flock: 260, paint: 261, gathering: 262, place: 263, turn: 264 } as const;
const MOST_TRIES = 24;
const unitOf = (hash: number): number => (hash >>> 8) / 0x1000000;

export function butterflyLight(sunElevation: number): number {
  return 1 - smoothstep(BUTTERFLIES.fullBelowSun, BUTTERFLIES.showsBelowSun, sunElevation);
}

export function butterflyColours(paint: ButterflyPaint): { readonly heart: Colour; readonly rim: Colour } {
  const { heart, rim } = BUTTERFLY_PAINTS[paint];
  return { heart: linearOf(heart), rim: linearOf(rim) };
}

export function butterflyGardens(seed: number): readonly ButterflyGarden[] {
  return gardenSites(seed)
    .filter((site) => !liesInWater(site, seed) && unitOf(hash3(site.id, SALT.flock, 0, seed)) < BUTTERFLIES.share)
    .map((site) => ({ site, up: normalize(site.centre), paint: hash3(site.id, SALT.paint, 0, seed) % BUTTERFLY_PAINT_NAMES.length }));
}

export const hasDarkNights = (up: Vec3): boolean => midnightSun(up) < BUTTERFLIES.darkBelowSun;

const isPerchable = (ground: GardenGround): ground is keyof typeof BUTTERFLY_PERCH_HEIGHTS => ground in BUTTERFLY_PERCH_HEIGHTS;

function onDisc(turn: number, share: number, reach: number): readonly [number, number] {
  const far = Math.sqrt(share) * reach;
  return [Math.cos(turn * 2 * Math.PI) * far, Math.sin(turn * 2 * Math.PI) * far];
}

export function butterflyPerches({ site }: ButterflyGarden, groundRadius: (up: Vec3) => number, count: number = BUTTERFLIES.each): readonly Perch[] {
  const roll = (salt: number, index: number, tried: number): number => unitOf(hash3(index, tried, salt, site.id));
  const onSite = (x: number, y: number): Vec3 => add(scale(site.east, x), scale(site.north, y));
  const reach = GARDENS.radius - BUTTERFLIES.keepsInside;
  const perchOf = (index: number): Perch | undefined => {
    const gathering = index % BUTTERFLIES.gatherings;
    const [middleX, middleY] = onDisc(roll(SALT.gathering, gathering, 0), roll(SALT.gathering, gathering, 1), reach * BUTTERFLIES.gatheringsWithin);
    for (let tried = 0; tried < MOST_TRIES; tried++) {
      const strays = 1 + tried / 4;
      const [x, y] = onDisc(roll(SALT.place, index, tried * 2), roll(SALT.place, index, tried * 2 + 1) ** 2, BUTTERFLIES.gatheringMetres * strays);
      const [atX, atY] = [middleX + x, middleY + y];
      const { ground } = gardenGround(atX, atY, site.id);
      if (!isPerchable(ground) || Math.hypot(atX, atY) > reach) continue;
      const [lowest, highest] = BUTTERFLY_PERCH_HEIGHTS[ground];
      const up = normalize(add(site.centre, onSite(atX, atY)));
      const turn = roll(SALT.turn, index, 0) * 2 * Math.PI;
      return { at: scale(up, groundRadius(up) + lowest + (highest - lowest) * roll(SALT.turn, index, 1)), ahead: onSite(Math.cos(turn), Math.sin(turn)) };
    }
    return undefined;
  };
  return Array.from({ length: count }, (_, index) => perchOf(index)).filter((perch) => perch !== undefined);
}
