/** @central What every corner of the deep caves sees of the lights that shine there, so rock throws soft shadows. `treeSeen` looks at the tree of light, and `skySeen` at the holes, the chimney, the doline and the arch, each counted by how much it shines there. The way to a light is walked as a cone that narrows from the light to the corner, so a shadow is sharp where its rock is near and melts away with distance. The stone is asked for on one coarse lattice and kept, since thousands of ways cross the same rock. */
import { add, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { CHIMNEY, DOLINE } from '../../world/roots/far-cave.ts';
import { farShareAt } from '../../world/roots/far-zone.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { GREAT_CAVE } from '../../world/roots/great-cave.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import { GREAT_SKYLIGHTS } from '../../world/roots/skylights.ts';

export const CAVE_SIGHT = { lattice: 3, chunk: 8, starts: 0.9, least: 0.8, strides: 0.85, most: 90, narrowest: 0.5, tree: 9, chimney: 7, arch: 26, facesAway: -0.35, tooFaint: 0.02, greatUnder: -157, clearOfTree: 10 } as const;

export interface CaveLight {
  readonly at: Vec3;
  readonly wide: number;
  readonly shines: number;
}

export interface Sight {
  readonly tree: number;
  readonly sky: number;
}

type Stone = (x: number, y: number, z: number) => number;

const S = CAVE_SIGHT;
const KEYS = 2 ** 12;
const HALF_KEYS = KEYS / 2;
const { box } = GREAT_CAVE;
const TREE: CaveLight = { at: [LIGHT_TREE.at[0], LIGHT_TREE.foot + LIGHT_TREE.heart, LIGHT_TREE.at[1]], wide: S.tree, shines: 1 };
const HOLES: readonly CaveLight[] = GREAT_SKYLIGHTS.map(({ at: [x, z], radius, foot }) => ({ at: [x, foot, z], wide: radius * 0.6, shines: radius }));
const FAR_SKIES: readonly CaveLight[] = [
  { at: [CHIMNEY.at[0], CHIMNEY.foot, CHIMNEY.at[1]], wide: S.chimney, shines: 34 },
  { at: [DOLINE.at[0], GORGE.rim, DOLINE.at[1]], wide: DOLINE.radius * 0.7, shines: DOLINE.radius },
  { at: [DOLINE.at[0], -46, DOLINE.at[1] - DOLINE.radius + 16], wide: S.arch, shines: 60 },
];
export const DAY_LIGHTS: readonly CaveLight[] = [...HOLES, ...FAR_SKIES];
const UNLIT: Sight = { tree: 1, sky: 1 };

export function keptStone(stone: Stone): Stone {
  const { lattice, chunk } = S;
  const chunks = new Map<number, Float32Array>();
  let [lastKey, last]: [number, Float32Array | undefined] = [NaN, undefined];
  const chunkAt = (key: number): Float32Array => {
    if (key === lastKey) return last!;
    let kept = chunks.get(key);
    if (!kept) {
      kept = new Float32Array(chunk ** 3).fill(NaN);
      chunks.set(key, kept);
    }
    [lastKey, last] = [key, kept];
    return kept;
  };
  const cornerAt = (i: number, j: number, k: number): number => {
    const [a, b, c] = [Math.floor(i / chunk), Math.floor(j / chunk), Math.floor(k / chunk)];
    const kept = chunkAt(((a + HALF_KEYS) * KEYS + b + HALF_KEYS) * KEYS + c + HALF_KEYS);
    const place = i - a * chunk + (j - b * chunk + (k - c * chunk) * chunk) * chunk;
    const known = kept[place]!;
    if (!Number.isNaN(known)) return known;
    return (kept[place] = stone(i * lattice, j * lattice, k * lattice));
  };
  return (x, y, z) => {
    const [i, j, k] = [Math.floor(x / lattice), Math.floor(y / lattice), Math.floor(z / lattice)];
    const [u, v, w] = [x / lattice - i, y / lattice - j, z / lattice - k];
    const along = (b: number, c: number): number => cornerAt(i, j + b, k + c) * (1 - u) + cornerAt(i + 1, j + b, k + c) * u;
    return (along(0, 0) * (1 - v) + along(1, 0) * v) * (1 - w) + (along(0, 1) * (1 - v) + along(1, 1) * v) * w;
  };
}

export function lightSeen(stone: Stone, from: Vec3, { at, wide }: CaveLight, clear: number): number {
  const way = sub(at, from);
  const metres = Math.hypot(...way);
  let seen = 1;
  for (let gone: number = S.starts; gone < metres - clear && gone < S.most;) {
    const share = gone / metres;
    const free = -stone(from[0] + way[0] * share, from[1] + way[1] * share, from[2] + way[2] * share);
    seen = Math.min(seen, 0.5 + (0.5 * free) / Math.max(S.narrowest, wide * share));
    if (seen <= 0) return 0;
    gone += Math.max(S.least, free * S.strides);
  }
  return smoothstep(0, 1, seen);
}

export function caveSight(stone: Stone): (corner: Vec3, normal: Vec3) => Sight {
  const kept = keptStone(stone);
  const facing = (corner: Vec3, normal: Vec3, { at }: CaveLight): boolean => dot(normalize(sub(at, corner)), normal) > S.facesAway;
  return (corner, normal) => {
    const isFar = farShareAt(corner) > 0;
    const isGreat = corner[1] < S.greatUnder && [0, 2].every((axis) => corner[axis]! > box.min[axis]! && corner[axis]! < box.max[axis]!);
    if (!isFar && !isGreat) return UNLIT;
    const from = add(corner, scale(normal, S.starts));
    const lights = (isFar ? FAR_SKIES : HOLES).map((light) => ({ light, weight: light.shines ** 2 / (light.shines ** 2 + distanceBetween(light.at, corner) ** 2) }));
    const whole = lights.reduce((sum, { weight }) => sum + weight, 0);
    const sky = lights.reduce((sum, { light, weight }) => sum + weight * (weight < whole * S.tooFaint || !facing(corner, normal, light) ? 0.5 : lightSeen(kept, from, light, light.wide)), 0) / whole;
    return { tree: isFar && facing(corner, normal, TREE) ? lightSeen(kept, from, TREE, S.clearOfTree) : 1, sky };
  };
}
