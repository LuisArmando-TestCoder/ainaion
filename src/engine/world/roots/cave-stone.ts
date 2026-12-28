/** @central What every great cave under the roots wears: the uneven beds of its walls, the teeth of stone that hang from its roof, and the pillars and boulders that stand on its floor. Each is a piece of the one density of the stone, in metres of open air, so a cave only says where its roof and its floor are and joins them to its halls. */
import { smoothstep } from '../../math/smoothstep.ts';
import { fbm3, gradientNoise3 } from '../noise.ts';

export interface RockBeds {
  readonly broadMetres: number;
  readonly broad: number;
  readonly fineMetres: number;
  readonly fine: number;
  readonly bedMetres: number;
  readonly beds: number;
  readonly bends: number;
}

export interface TeethPlan {
  readonly cell: number;
  readonly shortest: number;
  readonly longest: number;
  readonly atEdges: number;
  readonly girth: number;
  readonly widens: number;
  readonly stoutest: number;
  readonly share: number;
  readonly seed: number;
}

export interface Pillar {
  readonly at: readonly [x: number, z: number];
  readonly tall: number;
  readonly girth: number;
}

export type AirAt = (x: number, y: number, z: number) => number;

interface Tooth {
  readonly x: number;
  readonly z: number;
  readonly from: number;
  readonly tip: number;
  readonly girth: number;
}

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

export const scrambled = (i: number, j: number, salt: number): number => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2654435761);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

export const levelled = (y: number, { rise, soft }: { readonly rise: number; readonly soft: number }): number => {
  const level = y / rise;
  const step = Math.floor(level);
  return (step + smoothstep(0.5 - soft / 2, 0.5 + soft / 2, level - step)) * rise;
};

export function unevenRock({ broadMetres, broad, fineMetres, fine, bedMetres, beds, bends }: RockBeds, x: number, y: number, z: number): number {
  const bend = bends * gradientNoise3(x / 31, y / 31, z / 31, 641);
  const bed = Math.abs((((y + bend) / bedMetres) % 1 + 1) % 1 - 0.5) * 2;
  return broad * fbm3(x / broadMetres, y / (broadMetres * 0.8), z / broadMetres, 642, 2) + fine * gradientNoise3(x / fineMetres, y / (fineMetres * 0.55), z / fineMetres, 643) + beds * (smoothstep(0.2, 0.8, bed) - 0.5);
}

export function teethOf(plan: TeethPlan, roofAt: (x: number, z: number) => number | undefined, edgeAt: (x: number, z: number) => number): AirAt {
  const { cell, shortest, longest, atEdges, girth, widens, stoutest, share: grown, seed } = plan;
  const toothIn = (i: number, k: number): Tooth | null => {
    if (scrambled(i, k, seed) > grown) return null;
    const [x, z] = [(i + 0.15 + 0.7 * scrambled(i, k, seed + 1)) * cell, (k + 0.15 + 0.7 * scrambled(i, k, seed + 2)) * cell];
    const top = roofAt(x, z);
    if (top === undefined) return null;
    const long = (shortest + (longest - shortest) * scrambled(i, k, seed + 3) ** 2.2) * (1 + (atEdges - 1) * edgeAt(x, z));
    return { x, z, from: top + 5, tip: top - long, girth: Math.min(stoutest, girth + widens * long) };
  };
  const teeth = new Map<number, Tooth | null>();
  const toothAt = (i: number, k: number): Tooth | null => {
    const key = (i + 512) * 1024 + k + 512;
    let known = teeth.get(key);
    if (known === undefined) teeth.set(key, (known = toothIn(i, k)));
    return known;
  };
  return (x, y, z) => {
    const [i, k] = [Math.floor(x / cell), Math.floor(z / cell)];
    let nearest = Infinity;
    for (let a = i - 1; a <= i + 1; a++) for (let c = k - 1; c <= k + 1; c++) {
      const tooth = toothAt(a, c);
      if (!tooth) continue;
      const share = Math.max(0, Math.min(1, (y - tooth.tip) / (tooth.from - tooth.tip)));
      const aside = Math.hypot(x - tooth.x, z - tooth.z);
      nearest = Math.min(nearest, Math.hypot(aside, Math.max(0, tooth.tip - y)) - mix(girth * 0.8, tooth.girth, share ** 1.3));
    }
    return nearest;
  };
}

export const pillarsOf = (pillars: readonly Pillar[], floorAt: (x: number, z: number) => number): AirAt => (x, y, z) => {
  let nearest = Infinity;
  for (const { at: [px, pz], tall, girth } of pillars) {
    const aside = Math.hypot(x - px, z - pz);
    if (aside > girth * 3) continue;
    const share = Math.max(0, Math.min(1, (y - floorAt(px, pz)) / tall));
    const drums = 0.55 * Math.abs(Math.sin(y * 0.55 + aside * 0.1)) + 0.7 * gradientNoise3(x / 5, y / 9, z / 5, 517);
    nearest = Math.min(nearest, (Math.hypot(aside, Math.max(0, y - floorAt(px, pz) - tall)) - girth * (1 - 0.72 * share) - drums) * 0.85);
  }
  return nearest;
};
