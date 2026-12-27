/** @central The one great mountain: a shield as wide as the open country allows, after Olympus on Mars, with a level summit that carries the temple. It stands under the midnight sun: the planet's axis leans its pole towards the sun, and of all the places with room between the gardens, and so far from every sanctuary in the sea that its shore does not cut into the summit, the mountain takes the one where the sun stays highest at midnight, never below `lowestSun` (the sine of its height), so the sun circles the summit and never sets. It is found from the world seed alone, and it is ground like any other, so feet, plants, shadows and the giants all follow it. Its flanks show the striped earth of the coloured ranges, and the country around it is green, a summer meadow kept warm by the sun that never sets, with the snow of the pole beginning past it. The way up is a straight strip along `ahead`, kept free of gullies for the stairs, on the side where the country before the stairs is level and dry. MOUNT holds the size, all lengths in metres along the ground from the middle. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { gardenSites, liesInWater } from './garden-sites.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { type Reading, type Reshape, twin } from './planet-recipe.ts';
import { sierraLift } from './sierra.ts';
import { FIRST_HOME, midnightSun } from './sky.ts';
import { wildHeight } from './terrain.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';
import { FULL_TURN } from './turns.ts';

export const MOUNT = {
  reach: 152,
  joins: 30,
  summit: 50,
  low: 7.5,
  tall: 41,
  gentle: 0.72,
  gullyDeep: 3.4,
  gullyMetres: 13,
  foldTall: 3,
  foldMetres: 27,
  wayHalf: 17,
  wayEases: 12,
  stripedFrom: 118,
  stripedFull: 104,
  stripedTop: 49,
  frays: 9,
  frayMetres: 8,
  greenFull: 200,
  greenEnds: 245,
  greenDryness: 0.12,
  warmth: 2,
  warmFull: 160,
  warmEnds: 200,
  approach: { to: 192, half: 13, looksEvery: 8, aboveSea: 0.5, highest: 9 },
  clear: 134,
  roadKeepsOff: 112,
  directions: 40000,
  lowestSun: 0.1,
  fromHome: 420,
  fromGardens: 150,
  fromSanctuaries: 225,
  bearings: 48,
} as const;

export interface Mount {
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
}

const M = MOUNT;
const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const SALT = 290;
const metresBetween = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) * PLANET.radius;
const within = (metres: number): number => Math.cos(metres / PLANET.radius);
export const summitRadius = PLANET.radius + M.low + M.tall;

function hasLevelWay(up: Vec3, ahead: Vec3, seed: number): boolean {
  const { to, looksEvery, aboveSea, highest } = M.approach;
  const steps = Array.from({ length: Math.ceil((to - M.reach + M.joins) / looksEvery) + 1 }, (_, step) => M.reach - M.joins + step * looksEvery);
  return steps.every((metres) => {
    const place = add(scale(up, Math.cos(metres / PLANET.radius)), scale(ahead, Math.sin(metres / PLANET.radius)));
    const height = wildHeight(...scale(place, PLANET.radius), seed) + sierraLift(place, seed);
    return height > TERRAIN.seaLevel + aboveSea && height < highest;
  });
}

function findMount(seed: number): Mount | undefined {
  const sites = gardenSites(seed).map((site) => ({ garden: normalize(site.centre), room: liesInWater(site, seed) ? M.fromSanctuaries : M.fromGardens }));
  const gardens = sites.map(({ garden }) => garden);
  const hasRoom = (up: Vec3): boolean => sites.every(({ garden, room }) => metresBetween(garden, up) >= room);
  let best: { readonly up: Vec3; readonly sun: number } | undefined;
  for (let index = 0; index < M.directions; index++) {
    const height = 1 - (2 * (index + 0.5)) / M.directions;
    const ring = Math.sqrt(1 - height * height);
    const up: Vec3 = [ring * Math.cos(index * GOLDEN_TURN), height, ring * Math.sin(index * GOLDEN_TURN)];
    const sun = midnightSun(up);
    if (sun <= (best?.sun ?? M.lowestSun) || metresBetween(up, FIRST_HOME) < M.fromHome || !hasRoom(up)) continue;
    best = { up, sun };
  }
  if (!best) return undefined;
  const { up } = best;
  const east = normalize(cross([0, 1, 0], up));
  const north = cross(up, east);
  const toward = (turn: number): Vec3 => normalize([0, 1, 2].map((axis) => east[axis]! * Math.cos(turn) + north[axis]! * Math.sin(turn)) as unknown as Vec3);
  const near = gardens.filter((garden) => metresBetween(garden, up) < M.greenEnds);
  const openness = (ahead: Vec3): number => Math.min(...near.map((garden) => metresBetween(garden, normalize([0, 1, 2].map((axis) => up[axis]! + (ahead[axis]! * M.reach) / PLANET.radius) as unknown as Vec3))));
  const bearings = Array.from({ length: M.bearings }, (_, bearing) => toward((bearing / M.bearings) * FULL_TURN));
  const level = bearings.filter((ahead) => hasLevelWay(up, ahead, seed));
  const ahead = (level.length > 0 ? level : bearings).reduce((open, next) => (openness(next) > openness(open) ? next : open));
  return { up, ahead, aside: cross(ahead, up) };
}

const found = new Map<number, Mount | undefined>();

export function mountOf(seed: number): Mount | undefined {
  if (!found.has(seed)) found.set(seed, findMount(seed));
  return found.get(seed);
}

export const metresFromMount = (seed: number, direction: Vec3): number => {
  const mount = mountOf(seed);
  return mount ? metresBetween(mount.up, direction) : Infinity;
};

export function mountHeight(metres: number): number {
  const climbed = Math.max(0, Math.min(1, (M.reach - metres) / (M.reach - M.summit)));
  return M.low + M.tall * climbed * (M.gentle + (1 - M.gentle) * climbed);
}

export function deepestUnderSummit(metres: number): number {
  const climbed = Math.max(0, Math.min(1, (M.reach - metres) / (M.reach - M.summit)));
  return M.low + M.tall - mountHeight(metres) + 4 * climbed * (1 - climbed) * (M.foldTall + M.gullyDeep);
}

export function raisedByMount(height: number, direction: Vec3, seed: number): number {
  const mount = mountOf(seed);
  if (!mount || dot(direction, mount.up) < within(M.reach)) return height;
  const metres = metresBetween(direction, mount.up);
  const [x, y] = [dot(direction, mount.ahead) * PLANET.radius, dot(direction, mount.aside) * PLANET.radius];
  const climbed = Math.max(0, Math.min(1, (M.reach - metres) / (M.reach - M.summit)));
  const offWay = x > 0 ? smoothstep(M.wayHalf, M.wayHalf + M.wayEases, Math.abs(y)) : 1;
  const turn = Math.sqrt(x * x + y * y) + 1;
  const gully = Math.max(0, 1 - 3.2 * Math.abs(gradientNoise3(((x / turn) * M.reach) / 2 / M.gullyMetres, ((y / turn) * M.reach) / 2 / M.gullyMetres, metres / 70, SALT)));
  const fold = gradientNoise3(x / M.foldMetres, y / M.foldMetres, 0.5, SALT + 1);
  const carved = 4 * climbed * (1 - climbed) * offWay * (M.foldTall * fold - M.gullyDeep * gully);
  const share = 1 - smoothstep(M.reach - M.joins, M.reach, metres);
  return height + (mountHeight(metres) + carved - height) * share;
}

export function ledRoundMount(seed: number, points: readonly Vec3[]): readonly Vec3[] {
  const mount = mountOf(seed);
  if (!mount) return points;
  const ledFrom = (up: Vec3, point: Vec3): Vec3 => {
    if (metresBetween(point, up) >= M.roadKeepsOff) return point;
    const angle = M.roadKeepsOff / PLANET.radius;
    const toward = normalize(sub(point, scale(up, dot(point, up))));
    return add(scale(up, Math.cos(angle)), scale(toward, Math.sin(angle)));
  };
  return points.map((point) => ledFrom(scale(mount.up, -1), ledFrom(mount.up, point)));
}

export const isOffMount = (seed: number) => (direction: Vec3, metres: number): boolean => metresFromMount(seed, direction) > M.clear + metres;

export const isOffApproach = (seed: number) => (direction: Vec3, metres: number): boolean => {
  const mount = mountOf(seed);
  if (!mount || dot(direction, mount.up) < within(M.approach.to + metres)) return true;
  const [along, across] = [dot(direction, mount.ahead) * PLANET.radius, dot(direction, mount.aside) * PLANET.radius];
  return along < 0 || Math.abs(across) > M.approach.half + metres;
};

export function besideMount(seed: number, direction: Vec3, metres = 0): Vec3 {
  const mount = mountOf(seed);
  if (!mount || isOffMount(seed)(direction, metres)) return direction;
  const away = sub(direction, scale(mount.up, dot(direction, mount.up)));
  const toward = length(away) > 1e-6 ? normalize(away) : mount.ahead;
  const angle = (M.clear + metres + 1) / PLANET.radius;
  return add(scale(mount.up, Math.cos(angle)), scale(toward, Math.sin(angle)));
}

export function mountBareAt(direction: Vec3, seed: number): number {
  const mount = mountOf(seed);
  if (!mount || dot(direction, mount.up) < within(M.reach)) return 0;
  const [x, y] = [dot(direction, mount.ahead) * PLANET.radius, dot(direction, mount.aside) * PLANET.radius];
  const metres = metresBetween(direction, mount.up);
  const frayed = metres + M.frays * gradientNoise3(x / M.frayMetres, y / M.frayMetres, 1.5, SALT + 2);
  return smoothstep(M.stripedTop, M.stripedTop + 1.5, metres) * (1 - smoothstep(M.stripedFull, M.stripedFrom, frayed));
}

export function greenedByMount(dry: number, direction: Vec3, seed: number): number {
  const mount = mountOf(seed);
  if (!mount || dot(direction, mount.up) < within(M.greenEnds)) return dry;
  const share = 1 - smoothstep(M.greenFull, M.greenEnds, metresBetween(direction, mount.up));
  return dry + (Math.min(dry, M.greenDryness) - dry) * share;
}

export function warmedByMount(snowLine: number, direction: Vec3, seed: number): number {
  const mount = mountOf(seed);
  if (!mount || dot(direction, mount.up) < within(M.warmEnds)) return snowLine;
  return snowLine - M.warmth * (1 - smoothstep(M.warmFull, M.warmEnds, metresBetween(direction, mount.up)));
}

const f = (value: number): string => value.toFixed(7);
const vector = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export function mountWgsl(seed: number): string {
  const mount = mountOf(seed);
  if (!mount) {
    return `
fn raisedByMount(height: f32, direction: vec3f) -> f32 {
  return height;
}

fn mountBareAt(direction: vec3f) -> f32 {
  return 0.0;
}

fn mountNear(direction: vec3f) -> bool {
  return false;
}

fn greenedByMount(dry: f32, direction: vec3f) -> f32 {
  return dry;
}

fn warmedByMount(direction: vec3f) -> f32 {
  return 0.0;
}

fn chilledByMount(cold: f32, direction: vec3f) -> f32 {
  return warmedByMount(direction) + cold;
}
`;
  }
  return `
const MOUNT_UP = ${vector(mount.up)};

fn metresFromMount(direction: vec3f) -> f32 {
  return 2.0 * asin(min(1.0, 0.5 * distance(direction, MOUNT_UP))) * PLANET_RADIUS;
}

fn onMountAt(direction: vec3f) -> vec2f {
  return vec2f(dot(direction, ${vector(mount.ahead)}), dot(direction, ${vector(mount.aside)})) * PLANET_RADIUS;
}

fn mountNear(direction: vec3f) -> bool {
  return dot(direction, MOUNT_UP) > ${f(within(M.reach))};
}

fn raisedByMount(height: f32, direction: vec3f) -> f32 {
  if (!mountNear(direction)) {
    return height;
  }
  let metres = metresFromMount(direction);
  let at = onMountAt(direction);
  let climbed = clamp((${f(M.reach)} - metres) / ${f(M.reach - M.summit)}, 0.0, 1.0);
  let offWay = select(1.0, smoothstep(${f(M.wayHalf)}, ${f(M.wayHalf + M.wayEases)}, abs(at.y)), at.x > 0.0);
  let around = at / (length(at) + 1.0) * ${f(M.reach / 2 / M.gullyMetres)};
  let gully = max(0.0, 1.0 - 3.2 * abs(gradientNoise3(vec3f(around, metres / 70.0), ${SALT}u)));
  let fold = gradientNoise3(vec3f(at / ${f(M.foldMetres)}, 0.5), ${SALT + 1}u);
  let carved = 4.0 * climbed * (1.0 - climbed) * offWay * (${f(M.foldTall)} * fold - ${f(M.gullyDeep)} * gully);
  let raised = ${f(M.low)} + ${f(M.tall)} * climbed * (${f(M.gentle)} + ${f(1 - M.gentle)} * climbed) + carved;
  return mix(height, raised, 1.0 - smoothstep(${f(M.reach - M.joins)}, ${f(M.reach)}, metres));
}

fn mountBareAt(direction: vec3f) -> f32 {
  if (!mountNear(direction)) {
    return 0.0;
  }
  let metres = metresFromMount(direction);
  let frayed = metres + ${f(M.frays)} * gradientNoise3(vec3f(onMountAt(direction) / ${f(M.frayMetres)}, 1.5), ${SALT + 2}u);
  return smoothstep(${f(M.stripedTop)}, ${f(M.stripedTop + 1.5)}, metres) * (1.0 - smoothstep(${f(M.stripedFull)}, ${f(M.stripedFrom)}, frayed));
}

fn greenedByMount(dry: f32, direction: vec3f) -> f32 {
  let share = 1.0 - smoothstep(${f(M.greenFull)}, ${f(M.greenEnds)}, metresFromMount(direction));
  return mix(dry, min(dry, ${f(M.greenDryness)}), share);
}

fn warmedByMount(direction: vec3f) -> f32 {
  return ${f(-M.warmth)} * (1.0 - smoothstep(${f(M.warmFull)}, ${f(M.warmEnds)}, metresFromMount(direction)));
}

fn chilledByMount(cold: f32, direction: vec3f) -> f32 {
  return warmedByMount(direction) + cold;
}
`;
}

export const MOUNT_FORM: Reshape = twin('raisedByMount', raisedByMount, mountWgsl);
export const MOUNT_STRIPES: Reading = twin('mountBareAt', mountBareAt, mountWgsl);
export const MOUNT_GREEN: Reshape = twin('greenedByMount', greenedByMount, mountWgsl);
export const MOUNT_WARMTH: Reshape = twin('chilledByMount', warmedByMount, mountWgsl);
