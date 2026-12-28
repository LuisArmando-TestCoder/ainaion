/** @central The coloured ranges: broad hills folded into ridges and cut by gullies, laid over the widest open meadows. Where they stand is found from the world seed alone, well away from gardens and sanctuaries. sierraLift raises the ground and bareAt says how far the grass has given way to striped earth; the CPU and the shaders share both, so walking, shadows, plants and the giants' road all follow the same hills. SIERRA holds their size and SIERRA_SITES where they may stand. */
import { cross, dot, normalize, type Vec3 } from '../math/vec3.ts';
import { gardenSites } from './garden-sites.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';
import { type Reading, type Reshape, twin } from './planet-recipe.ts';
import { ringAround } from './rings.ts';
import { dryness, mountainMask, wildHeight } from './terrain.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';
import { FULL_TURN } from './turns.ts';

export const SIERRA = {
  reach: 52,
  risesWithin: 30,
  edgeWanders: 8,
  edgeMetres: 22,
  tall: 19,
  lowest: 0.2,
  crestMetres: 21,
  crestRuns: 72,
  crestSharp: 2.3,
  crestSoft: 0.05,
  crestPower: 1.2,
  bends: 11,
  bendMetres: 46,
  broadMetres: 38,
  broadShare: 0.45,
  gullyMetres: 7,
  gullyRuns: 17,
  gullyDeep: 1.5,
  bareFrom: 0.03,
  bareFull: 0.17,
  bareFrays: 0.09,
  bareFrayMetres: 5,
} as const;

export const SIERRA_SITES = {
  directions: 5000,
  most: 3,
  apart: 62,
  fromGardens: 126,
  innerRing: 24,
  outerRing: 44,
  bearings: 14,
  openShare: 0.74,
  wettest: 0.42,
  mostMountain: 0.3,
  aboveSea: 0.7,
  highestLatitude: 0.56,
} as const;

export interface Sierra {
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
  readonly own: number;
}

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const SALT = 260;
const COSINE_REACH = Math.cos((SIERRA.reach + SIERRA.edgeWanders) / PLANET.radius);
const metresBetween = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;
const isOpenMeadow = (up: Vec3, seed: number): boolean => {
  const [x, y, z] = [up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius];
  return dryness(x, y, z, seed) < SIERRA_SITES.wettest && mountainMask(x, y, z, seed) < SIERRA_SITES.mostMountain && wildHeight(x, y, z, seed) > TERRAIN.seaLevel + SIERRA_SITES.aboveSea;
};

function turnedSite(up: Vec3, index: number, seed: number): Sierra {
  const roll = hash3(index, 0, 0, seed + SALT);
  const turn = ((roll >>> 8) / 0x1000000) * FULL_TURN;
  const east = normalize(cross(Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], up));
  const north = cross(up, east);
  const ahead = normalize([0, 1, 2].map((axis) => east[axis]! * Math.cos(turn) + north[axis]! * Math.sin(turn)) as unknown as Vec3);
  return { up, ahead, aside: cross(ahead, up), own: (roll & 0xff) + 0.37 };
}

function findSierras(seed: number): readonly Sierra[] {
  const gardens = gardenSites(seed).map(({ centre }) => normalize(centre));
  const roomy: { readonly up: Vec3; readonly index: number; readonly room: number }[] = [];
  for (let index = 0; index < SIERRA_SITES.directions; index++) {
    const height = 1 - (2 * (index + 0.5)) / SIERRA_SITES.directions;
    if (Math.abs(height) > SIERRA_SITES.highestLatitude) continue;
    const ring = Math.sqrt(1 - height * height);
    const up: Vec3 = [ring * Math.cos(index * GOLDEN_TURN), height, ring * Math.sin(index * GOLDEN_TURN)];
    const room = Math.min(...gardens.map((garden) => metresBetween(garden, up)));
    if (room < SIERRA_SITES.fromGardens || !isOpenMeadow(up, seed)) continue;
    const around = [...ringAround(up, SIERRA_SITES.innerRing, SIERRA_SITES.bearings), ...ringAround(up, SIERRA_SITES.outerRing, SIERRA_SITES.bearings)];
    if (around.filter((point) => isOpenMeadow(point, seed)).length >= around.length * SIERRA_SITES.openShare) roomy.push({ up, index, room });
  }
  const chosen: Sierra[] = [];
  for (const { up, index } of roomy.sort((a, b) => b.room - a.room)) {
    if (chosen.length === SIERRA_SITES.most) break;
    if (chosen.every((other) => metresBetween(other.up, up) > SIERRA_SITES.apart)) chosen.push(turnedSite(up, index, seed));
  }
  return chosen;
}

const found = new Map<number, readonly Sierra[]>();

export function sierrasOf(seed: number): readonly Sierra[] {
  const known = found.get(seed) ?? findSierras(seed);
  found.set(seed, known);
  return known;
}

interface Spot {
  readonly x: number;
  readonly y: number;
  readonly share: number;
}

function spotOn({ up, ahead, aside, own }: Sierra, direction: Vec3): Spot | undefined {
  if (dot(direction, up) < COSINE_REACH) return undefined;
  const [x, y] = [dot(direction, ahead) * PLANET.radius, dot(direction, aside) * PLANET.radius];
  const wandered = Math.sqrt(x * x + y * y) + SIERRA.edgeWanders * gradientNoise3(x / SIERRA.edgeMetres, y / SIERRA.edgeMetres, own + 30, SALT);
  const share = 1 - smoothstep(SIERRA.reach - SIERRA.risesWithin, SIERRA.reach, wandered);
  return share > 0 ? { x, y, share } : undefined;
}

function riseAt({ own }: Sierra, { x, y, share }: Spot): number {
  const bend = SIERRA.bends * gradientNoise3(x / SIERRA.bendMetres, y / SIERRA.bendMetres, own, SALT + 1);
  const fold = gradientNoise3((y + bend) / SIERRA.crestMetres, x / SIERRA.crestRuns, own, SALT + 2);
  const crest = Math.max(0, 1 - Math.sqrt(fold * fold + SIERRA.crestSoft * SIERRA.crestSoft) * SIERRA.crestSharp) ** SIERRA.crestPower;
  const broad = 0.5 + 0.75 * gradientNoise3(x / SIERRA.broadMetres, y / SIERRA.broadMetres, own + 9, SALT + 3);
  const gully = Math.max(0, 1 - 4 * Math.abs(gradientNoise3((x + bend) / SIERRA.gullyMetres, y / SIERRA.gullyRuns, own + 17, SALT + 4)));
  return share * (SIERRA.tall * (SIERRA.lowest + (1 - SIERRA.lowest) * crest * (1 - SIERRA.broadShare + SIERRA.broadShare * broad)) - SIERRA.gullyDeep * gully * 4 * crest * (1 - crest));
}

export function sierraLift(direction: Vec3, seed: number): number {
  let rise = 0;
  for (const sierra of sierrasOf(seed)) {
    const spot = spotOn(sierra, direction);
    if (spot) rise = Math.max(rise, riseAt(sierra, spot));
  }
  return rise;
}

export function bareAt(direction: Vec3, seed: number): number {
  let bare = 0;
  for (const sierra of sierrasOf(seed)) {
    const spot = spotOn(sierra, direction);
    if (!spot) continue;
    const frayed = spot.share + SIERRA.bareFrays * gradientNoise3(spot.x / SIERRA.bareFrayMetres, spot.y / SIERRA.bareFrayMetres, sierra.own + 40, SALT + 5);
    bare = Math.max(bare, smoothstep(SIERRA.bareFrom, SIERRA.bareFull, frayed));
  }
  return bare;
}

const f = (value: number): string => value.toFixed(7);
const vector = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;
const noise = (x: string, y: string, z: string, salt: number): string => `gradientNoise3(vec3f(${x}, ${y}, ${z}), ${SALT + salt}u)`;

export function sierraWgsl(seed: number): string {
  const sierras = sierrasOf(seed);
  const sites = sierras.map(({ up, ahead, aside, own }) => `Sierra(${vector(up)}, ${f(own)}, ${vector(ahead)}, ${vector(aside)})`).join(', ');
  const highestOf = (most: string, reading: string): string => (sierras.length === 0 ? '' : `  for (var nth = 0u; nth < ${sierras.length}u; nth++) {
    ${most} = max(${most}, ${reading}(SIERRA_SITES[nth], direction));
  }`);
  return `
struct Sierra {
  up: vec3f,
  own: f32,
  ahead: vec3f,
  aside: vec3f,
}
${sierras.length === 0 ? '' : `const SIERRA_SITES = array<Sierra, ${sierras.length}>(${sites});`}

fn sierraSpot(site: Sierra, direction: vec3f) -> vec3f {
  if (dot(direction, site.up) < ${f(COSINE_REACH)}) {
    return vec3f(0.0);
  }
  let x = dot(direction, site.ahead) * PLANET_RADIUS;
  let y = dot(direction, site.aside) * PLANET_RADIUS;
  let wandered = length(vec2f(x, y)) + ${f(SIERRA.edgeWanders)} * ${noise(`x / ${f(SIERRA.edgeMetres)}`, `y / ${f(SIERRA.edgeMetres)}`, 'site.own + 30.0', 0)};
  return vec3f(x, y, 1.0 - smoothstep(${f(SIERRA.reach - SIERRA.risesWithin)}, ${f(SIERRA.reach)}, wandered));
}

fn sierraRise(site: Sierra, direction: vec3f) -> f32 {
  let spot = sierraSpot(site, direction);
  if (spot.z <= 0.0) {
    return 0.0;
  }
  let bend = ${f(SIERRA.bends)} * ${noise(`spot.x / ${f(SIERRA.bendMetres)}`, `spot.y / ${f(SIERRA.bendMetres)}`, 'site.own', 1)};
  let fold = ${noise(`(spot.y + bend) / ${f(SIERRA.crestMetres)}`, `spot.x / ${f(SIERRA.crestRuns)}`, 'site.own', 2)};
  let crest = pow(max(0.0, 1.0 - sqrt(fold * fold + ${f(SIERRA.crestSoft ** 2)}) * ${f(SIERRA.crestSharp)}), ${f(SIERRA.crestPower)});
  let broad = 0.5 + 0.75 * ${noise(`spot.x / ${f(SIERRA.broadMetres)}`, `spot.y / ${f(SIERRA.broadMetres)}`, 'site.own + 9.0', 3)};
  let gully = max(0.0, 1.0 - 4.0 * abs(${noise(`(spot.x + bend) / ${f(SIERRA.gullyMetres)}`, `spot.y / ${f(SIERRA.gullyRuns)}`, 'site.own + 17.0', 4)}));
  return spot.z * (${f(SIERRA.tall)} * (${f(SIERRA.lowest)} + ${f(1 - SIERRA.lowest)} * crest * (${f(1 - SIERRA.broadShare)} + ${f(SIERRA.broadShare)} * broad)) - ${f(SIERRA.gullyDeep)} * gully * 4.0 * crest * (1.0 - crest));
}

fn sierraBare(site: Sierra, direction: vec3f) -> f32 {
  let spot = sierraSpot(site, direction);
  if (spot.z <= 0.0) {
    return 0.0;
  }
  let frayed = spot.z + ${f(SIERRA.bareFrays)} * ${noise(`spot.x / ${f(SIERRA.bareFrayMetres)}`, `spot.y / ${f(SIERRA.bareFrayMetres)}`, 'site.own + 40.0', 5)};
  return smoothstep(${f(SIERRA.bareFrom)}, ${f(SIERRA.bareFull)}, frayed);
}

fn raisedBySierras(height: f32, direction: vec3f) -> f32 {
  var rise = 0.0;
${highestOf('rise', 'sierraRise')}
  return height + rise;
}

fn bareAt(direction: vec3f) -> f32 {
  var bare = 0.0;
${highestOf('bare', 'sierraBare')}
  return bare;
}

fn sierraNear(direction: vec3f) -> bool {
  return ${sierras.map(({ up }) => `dot(direction, ${vector(up)}) > ${f(COSINE_REACH)}`).join(' || ') || 'false'};
}
`;
}

export const SIERRAS: Reshape = twin('raisedBySierras', (height, up, seed) => height + sierraLift(up, seed), sierraWgsl);
export const SIERRA_STRIPES: Reading = twin('bareAt', bareAt, sierraWgsl);
