/** @central The one salt flat of a planet, after the Salar de Uyuni in the rains: a plain of white salt under a film of still water no deeper than a finger, so that by day the sky lies on the ground and by night the stars do. It is a place of its own and a planet never has a second one. The first planet has none (saltFlatOf answers undefined for the seeds in WITHOUT_SALT, and everything that asks then leaves the land, the water and the picture as they are); every other world has one. Where it lies is found from the world seed alone: away from gardens, sanctuaries, the great mountain, the tree of light, the coloured ranges and home, out of the snow, where the land is lowest and most even already. The bed lies just under the level of the sea, so the sea itself is the film; towards its shore the salt rises out of the water as a dry crust, and past that the land is given back to its own shape. ground.ts joins it into the height that everything reads, biome.ts keeps all that grows off the salt, terrain.wgsl.ts paints the crust and composite.wgsl.ts the mirror. SALT_FLAT holds the measures, in metres along the ground from the middle. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { gardenSites, liesInWater } from './garden-sites.ts';
import { MOUNT, mountOf } from './mount.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { type Reading, type Reshape, twin } from './planet-recipe.ts';
import { ringAround } from './rings.ts';
import { SIERRA, sierrasOf } from './sierra.ts';
import { FIRST_HOME } from './sky.ts';
import { wildHeight } from './terrain.ts';
import { PLANET, TERRAIN, WORLD_SEED } from './terrain-params.ts';

export const SALT_FLAT = {
  filmTo: 84,
  crustFrom: 93,
  saltEnds: 97,
  frays: 5,
  frayMetres: 14,
  softensOver: 9,
  reach: 132,
  filmDeep: 0.035,
  crustRises: 0.14,
  wanders: 8,
  wanderMetres: 26,
  directions: 9000,
  highestLatitude: 0.6,
  fromGardens: 26,
  fromSanctuaries: 78,
  fromTree: 60,
  fromHome: 210,
  looksAt: [0, 25, 50, 75, 100, 125],
  bearings: 10,
  viewFrom: 30,
} as const;

export interface SaltFlat {
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
}

const S = SALT_FLAT;
const SALT = 330;
const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const SEA_RADIUS = PLANET.radius + TERRAIN.seaLevel;
const BED = TERRAIN.seaLevel - S.filmDeep;
const FARTHEST = S.reach + S.wanders;

const metresBetween = (a: Vec3, b: Vec3): number => 2 * Math.asin(Math.min(1, 0.5 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))) * SEA_RADIUS;

function findSaltFlat(seed: number): SaltFlat | undefined {
  const mount = mountOf(seed);
  const keptClear = [
    ...gardenSites(seed).map((site) => ({ up: normalize(site.centre), metres: liesInWater(site, seed) ? S.fromSanctuaries : S.fromGardens })),
    ...sierrasOf(seed).map(({ up }) => ({ up, metres: SIERRA.reach + SIERRA.edgeWanders })),
    { up: normalize(FIRST_HOME), metres: S.fromHome - S.reach },
    ...(mount ? [{ up: mount.up, metres: MOUNT.approach.to }, { up: [-mount.up[0], -mount.up[1], -mount.up[2]] as Vec3, metres: S.fromTree }] : []),
  ];
  const unevenness = (up: Vec3): number => {
    const spots = S.looksAt.flatMap((metres) => (metres === 0 ? [up] : ringAround(up, metres, S.bearings)));
    return spots.reduce((sum, [x, y, z]) => sum + Math.abs(wildHeight(x * PLANET.radius, y * PLANET.radius, z * PLANET.radius, seed) - TERRAIN.seaLevel), 0) / spots.length;
  };
  let best: { readonly up: Vec3; readonly uneven: number } | undefined;
  for (let index = 0; index < S.directions; index++) {
    const height = 1 - (2 * (index + 0.5)) / S.directions;
    if (Math.abs(height) > S.highestLatitude) continue;
    const ring = Math.sqrt(1 - height * height);
    const up: Vec3 = [ring * Math.cos(index * GOLDEN_TURN), height, ring * Math.sin(index * GOLDEN_TURN)];
    if (!keptClear.every((kept) => metresBetween(kept.up, up) >= kept.metres + S.reach)) continue;
    const uneven = unevenness(up);
    if (!best || uneven < best.uneven) best = { up, uneven };
  }
  if (!best) return undefined;
  const { up } = best;
  const ahead = normalize(cross([0, 1, 0], up));
  return { up, ahead, aside: cross(ahead, up) };
}

const WITHOUT_SALT: ReadonlySet<number> = new Set([WORLD_SEED]);

const found = new Map<number, SaltFlat | undefined>();

export function saltFlatOf(seed: number): SaltFlat | undefined {
  if (WITHOUT_SALT.has(seed)) return undefined;
  if (!found.has(seed)) found.set(seed, findSaltFlat(seed));
  return found.get(seed);
}

export const metresFromSaltFlat = (seed: number, direction: Vec3): number => {
  const flat = saltFlatOf(seed);
  return flat ? metresBetween(flat.up, direction) : Infinity;
};

export const isOffSalt = (seed: number) => (direction: Vec3, metres: number): boolean => metresFromSaltFlat(seed, direction) > S.saltEnds + S.softensOver + metres;

export function besideSalt(seed: number, direction: Vec3, metres = 0): Vec3 {
  const flat = saltFlatOf(seed);
  if (!flat || isOffSalt(seed)(direction, metres)) return direction;
  const away = sub(direction, scale(flat.up, dot(direction, flat.up)));
  const toward = length(away) > 1e-6 ? normalize(away) : flat.ahead;
  const angle = (S.saltEnds + S.softensOver + metres + 1) / SEA_RADIUS;
  return add(scale(flat.up, Math.cos(angle)), scale(toward, Math.sin(angle)));
}

export function saltView(seed: number): { readonly at: Vec3; readonly toward: Vec3 } | undefined {
  const flat = saltFlatOf(seed);
  return flat && { at: normalize(add(flat.up, scale(flat.ahead, S.viewFrom / SEA_RADIUS))), toward: flat.up };
}

const REACHES = Math.cos(FARTHEST / SEA_RADIUS);

export function flattenedToSalt(height: number, direction: Vec3, seed: number): number {
  const flat = saltFlatOf(seed);
  if (!flat || dot(direction, flat.up) < REACHES) return height;
  const metres = metresBetween(flat.up, direction);
  const [x, y] = [dot(direction, flat.ahead) * SEA_RADIUS, dot(direction, flat.aside) * SEA_RADIUS];
  const shore = metres + S.wanders * gradientNoise3(x / S.wanderMetres, y / S.wanderMetres, 0.5, SALT);
  const bed = BED + (S.filmDeep + S.crustRises) * smoothstep(S.filmTo, S.crustFrom, shore);
  return bed + (height - bed) * smoothstep(S.saltEnds, S.reach, metres);
}

export function saltAt(direction: Vec3, seed: number): number {
  const flat = saltFlatOf(seed);
  if (!flat || dot(direction, flat.up) < REACHES) return 0;
  const [x, y] = [dot(direction, flat.ahead) * SEA_RADIUS, dot(direction, flat.aside) * SEA_RADIUS];
  const frayed = metresBetween(flat.up, direction) + S.wanders * gradientNoise3(x / S.wanderMetres, y / S.wanderMetres, 0.5, SALT) + S.frays * gradientNoise3(x / S.frayMetres, y / S.frayMetres, 1.5, SALT + 1);
  return 1 - smoothstep(S.saltEnds, S.saltEnds + S.softensOver, frayed);
}

const f = (value: number): string => value.toFixed(7);
const vector = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export function saltFlatWgsl(seed: number): string {
  const flat = saltFlatOf(seed);
  if (!flat) {
    return `
fn flattenedToSalt(height: f32, direction: vec3f) -> f32 {
  return height;
}

fn saltOn(direction: vec3f) -> f32 {
  return 0.0;
}

fn saltPlace(direction: vec3f) -> vec2f {
  return vec2f(0.0);
}
`;
  }
  return `
const SALT_UP = ${vector(flat.up)};

fn saltPlace(direction: vec3f) -> vec2f {
  return vec2f(dot(direction, ${vector(flat.ahead)}), dot(direction, ${vector(flat.aside)})) * SEA_RADIUS;
}

fn saltMetres(direction: vec3f) -> f32 {
  return 2.0 * asin(min(1.0, 0.5 * distance(direction, SALT_UP))) * SEA_RADIUS;
}

fn saltShore(place: vec2f) -> f32 {
  return ${f(S.wanders)} * gradientNoise3(vec3f(place / ${f(S.wanderMetres)}, 0.5), ${SALT}u);
}

fn flattenedToSalt(height: f32, direction: vec3f) -> f32 {
  if (dot(direction, SALT_UP) < ${f(REACHES)}) {
    return height;
  }
  let metres = saltMetres(direction);
  let bed = ${f(BED)} + ${f(S.filmDeep + S.crustRises)} * smoothstep(${f(S.filmTo)}, ${f(S.crustFrom)}, metres + saltShore(saltPlace(direction)));
  return bed + (height - bed) * smoothstep(${f(S.saltEnds)}, ${f(S.reach)}, metres);
}

fn saltOn(direction: vec3f) -> f32 {
  if (dot(direction, SALT_UP) < ${f(REACHES)}) {
    return 0.0;
  }
  let place = saltPlace(direction);
  let frayed = saltMetres(direction) + saltShore(place) + ${f(S.frays)} * gradientNoise3(vec3f(place / ${f(S.frayMetres)}, 1.5), ${SALT + 1}u);
  return 1.0 - smoothstep(${f(S.saltEnds)}, ${f(S.saltEnds + S.softensOver)}, frayed);
}
`;
}

export const SALT_LEVEL: Reshape = twin('flattenedToSalt', flattenedToSalt, saltFlatWgsl);
export const SALT_COVER: Reading = twin('saltOn', saltAt, saltFlatWgsl);
