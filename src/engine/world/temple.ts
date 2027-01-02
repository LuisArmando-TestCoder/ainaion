/** @central The temple on the summit of the great mountain, as numbers: a stone stairway up its flank under many torii, with landings that open onto terraces, then wooden platforms on many levels, a court open to the sky with room for one tree, two covered walks, a five-storey pagoda, a dance stage, viewing stages that stand on stilts over the slope, small shrines, and the great hall (shrine.ts) on the highest platform. A point of the temple is given as ahead, where the stairway arrives, height above the level summit, and aside, both measured along the ground, so every platform follows the curve of the planet; `templePlace` puts it in the world. TEMPLE holds every size in metres, `levelsOf` every platform and `flightsOf` every flight of steps between them; the meshes, the feet and the camera read the same numbers. */
import { madeOnce } from '../math/made-once.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { STONE_SHAPES } from '../mappings/geometry/index.ts';
import type { RevealingTree } from './revealing-tree.ts';
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { MOUNT, mountOf, summitRadius } from './mount.ts';
import { type Planet, surfaceRadius } from './planet.ts';
import { hallDecks, inHallFootprint, inShrine, isWallOf, SHRINE, type Shrine, shrineFloorAt, shrineOn, shrineTopAt } from './shrine.ts';
import type { Sight } from './voxel-sight.ts';
import { PLANET } from './terrain-params.ts';
import { TORII } from './torii.ts';
import type { Timberwork } from './timberwork.ts';

export const TEMPLE = {
  laid: 0.08,
  court: { from: -16.5, to: 17, side: 29, top: 2.4 },
  terrace: { from: -47.5, to: -16.5, side: 20, top: 4.9 },
  hall: -33,
  gravel: 8.5,
  rail: { half: 0.16, tall: 0.95, post: 2.1 },
  walk: { from: -12, to: 13, inner: 19.4, outer: 24.6, floor: 0.16, tall: 3.3, pitch: 4.166667, reach: 0.17 },
  bench: { deep: 0.28, tall: 0.45, half: 1.45 },
  tower: { at: [[29, 20], [29, -20]], half: 3.4, tall: 5.4, upper: 2.9 },
  pagoda: { at: [2, 39.4], base: 4.4, half: 3.2, tiers: 5, tier: 3.15, shrinks: 0.3, eaves: 2.1 },
  dance: { at: [2, -39.4], half: 4, floor: 0.7, column: 0.19, tall: 3.7 },
  shelters: { at: [[-23, 52], [-23, -52], [39, 43], [39, -43]], half: 2.7, column: 0.16, tall: 2.9 },
  guardians: { at: [[24.6, 10.4], [24.6, -10.4]], reach: 0.85, turn: 0.32, stands: 1.02, slabs: [{ low: -0.3, half: 0.85, tall: 0.5 }, { low: 0.2, half: 0.68, tall: 0.6 }, { low: 0.8, half: 0.8, tall: 0.22 }], slabWide: 0.8 },
  giant: { at: [43.5, 15], turn: -0.3, tall: 11, base: { half: [3.5, 2.5], tall: 1.5 } },
  lamps: [[35, 6], [35, -6], [43, 6], [43, -6], [27.4, 6], [27.4, -6], [13.6, 13.6], [13.6, -13.6], [-13, 13.6], [-13, -13.6]],
  lamp: { reach: 0.24, tall: 3.6, everyTreads: 17 },
  rim: { at: 53.4, half: 0.2, tall: 0.95, opens: 4.4 },
  torii: { great: [51.2, 70.5, 100.5, 143, 161], greatScale: 1.95, rowFrom: 106, rowTo: 121, rowEvery: 1.5, rowScale: 1.62 },
  shrines: { at: [[23, 38.5], [23, -38.5], [-41, 28.5], [-41, -28.5]], half: 1.5, deep: 1.25, base: 0.5, tall: 2.5, gate: 4.2, gateScale: 0.82 },
  stair: { half: 3.5, wall: 0.42, wallTall: 0.62, rise: 0.17, deep: 0.36, starts: 165, step: 0.03, sinks: 4.2 },
  landings: { at: [76, 95, 127], long: 5.4, onward: 3.4, side: 15.5 },
  treeRoom: 11,
  gateBeforeTree: 14,
  reach: 57,
  door: 24,
  lid: { summit: { over: 28, full: 58, ends: 102 }, stair: { over: 13, half: 19, halfEnds: 45, full: 168, ends: 195 } },
} as const;

const T = TEMPLE;

export interface Tread {
  readonly from: number;
  readonly to: number;
  readonly top: number;
}

export interface Temple {
  readonly foot: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
  readonly shrine: Shrine;
  readonly treads: readonly Tread[];
  readonly landings: readonly Level[];
}

export interface Level {
  readonly x: readonly [from: number, to: number];
  readonly z: readonly [from: number, to: number];
  readonly top: number;
}

export interface Flight {
  readonly axis: 'x' | 'z';
  readonly edge: number;
  readonly sign: 1 | -1;
  readonly count: number;
  readonly deep: number;
  readonly middle: number;
  readonly half: number;
  readonly low: number;
  readonly high: number;
}

export function bent([x, height, z]: Vec3): Vec3 {
  const metres = Math.hypot(x, z);
  if (metres < 1e-9) return [0, height, 0];
  const [out, radius] = [(Math.sin(metres / summitRadius) * (summitRadius + height)) / metres, Math.cos(metres / summitRadius) * (summitRadius + height)];
  return [x * out, radius - summitRadius, z * out];
}

export function templePlace({ foot, up, ahead, aside }: Pick<Temple, 'foot' | 'up' | 'ahead' | 'aside'>, at: Vec3): Vec3 {
  const [x, y, z] = bent(at);
  return add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));
}

export function onTemple({ up, ahead, aside }: Pick<Temple, 'up' | 'ahead' | 'aside'>, direction: Vec3): readonly [ahead: number, aside: number] {
  const [a, b] = [dot(direction, ahead), dot(direction, aside)];
  const flat = Math.hypot(a, b);
  const metres = Math.atan2(flat, dot(direction, up)) * summitRadius;
  return flat < 1e-12 ? [0, 0] : [(a / flat) * metres, (b / flat) * metres];
}

function treadsDown(planet: Planet, up: Vec3, ahead: Vec3): Pick<Temple, 'treads' | 'landings'> {
  const { starts, step, rise, deep, half, wall } = T.stair;
  const { at, long, onward, side } = T.landings;
  const groundAt = (x: number): number => surfaceRadius(planet, add(scale(up, Math.cos(x / summitRadius)), scale(ahead, Math.sin(x / summitRadius)))) - summitRadius + 0.03;
  const treads: Tread[] = [];
  const landings: Level[] = [];
  let [to, top]: [number, number] = [T.rim.at - 0.6, T.laid];
  while (to < starts && treads.length < 1000) {
    let from = to + deep;
    const landing = at.findIndex((metres) => to <= metres && from > metres);
    if (landing >= 0) {
      from = to + long;
      const [near, far] = [half + wall, side];
      landings.push({ x: [to, from + onward], z: landing % 2 === 0 ? [near, far] : [-far, -near], top });
    } else {
      while (groundAt(from) > top - rise && from < starts + 6) from += step;
    }
    treads.push({ from, to, top });
    [to, top] = [from, top - rise];
  }
  return { treads: treads.reverse(), landings };
}

const built = new WeakMap<Planet, Temple | null>();

export function templeOn(planet: Planet): Temple | undefined {
  if (!built.has(planet)) {
    const mount = mountOf(planet.seed);
    const make = ({ up, ahead }: { readonly up: Vec3; readonly ahead: Vec3 }): Temple => {
      const frame = { foot: scale(up, summitRadius), up, ahead, aside: cross(ahead, up) };
      const foot = templePlace(frame, [T.hall, T.terrace.top + SHRINE.floor, 0]);
      const beyond = normalize(foot);
      return { ...frame, shrine: shrineOn({ foot, ahead: normalize(add(ahead, scale(beyond, -dot(ahead, beyond)))) }), ...treadsDown(planet, up, ahead) };
    };
    built.set(planet, mount ? make(mount) : null);
  }
  return built.get(planet) ?? undefined;
}

export function treeGateOf(temple: Temple): { readonly ground: Vec3; readonly facing: Vec3 } {
  const ground = templePlace(temple, [T.gateBeforeTree, T.court.top, 0]);
  return { ground, facing: normalize(tangentPart(sub(templePlace(temple, [0, T.court.top, 0]), ground), normalize(ground))) };
}

export const revealingTreeOf = (temple: Temple): RevealingTree => ({ at: templePlace(temple, [0, T.court.top, 0]), up: temple.up, free: T.treeRoom });

const mirrored = (level: Level): readonly Level[] => [level, { ...level, z: [-level.z[1], -level.z[0]] }];
const { court, terrace } = T;
export const summitLevels = {
  court: { x: [court.from, court.to], z: [-court.side, court.side], top: court.top },
  terrace: { x: [terrace.from, terrace.to], z: [-terrace.side, terrace.side], top: terrace.top },
  pagoda: { x: [-7, 11], z: [31.8, 47], top: 3.6 },
  dance: { x: [-7, 11], z: [-47, -31.8], top: 1.25 },
  backStages: mirrored({ x: [-31, -15], z: [34, 57], top: 0.95 }),
  frontStages: mirrored({ x: [33, 45], z: [27, 48], top: 0.6 }),
} as const satisfies Record<string, Level | readonly Level[]>;
const S = summitLevels;
const levelsWith = madeOnce((landings: readonly Level[]): readonly Level[] => [S.court, S.terrace, S.pagoda, S.dance, ...S.backStages, ...S.frontStages, ...landings]);
export const levelsOf = ({ landings }: Pick<Temple, 'landings'>): readonly Level[] => levelsWith(landings);

export const flightsOf: readonly Flight[] = [
  { axis: 'x', edge: court.to, sign: 1, count: 13, deep: 0.4, middle: 0, half: 8, low: T.laid, high: court.top },
  { axis: 'x', edge: terrace.to, sign: 1, count: 14, deep: 0.35, middle: 0, half: 7, low: court.top, high: terrace.top },
  { axis: 'z', edge: S.pagoda.z[0], sign: -1, count: 7, deep: 0.4, middle: 2, half: 3, low: court.top, high: S.pagoda.top },
  { axis: 'z', edge: -court.side, sign: -1, count: 7, deep: 0.4, middle: 2, half: 3, low: S.dance.top, high: court.top },
  { axis: 'x', edge: S.pagoda.x[1], sign: 1, count: 20, deep: 0.36, middle: 44.3, half: 1.8, low: T.laid, high: S.pagoda.top },
  { axis: 'x', edge: S.dance.x[1], sign: 1, count: 6, deep: 0.4, middle: -44.3, half: 1.8, low: T.laid, high: S.dance.top },
  ...([1, -1] as const).flatMap((sign): readonly Flight[] => [
    { axis: 'z', edge: sign * 34, sign: sign === 1 ? -1 : 1, count: 5, deep: 0.4, middle: -23, half: 3.4, low: T.laid, high: S.backStages[0]!.top },
    { axis: 'z', edge: sign * 27, sign: sign === 1 ? -1 : 1, count: 3, deep: 0.4, middle: 39, half: 3, low: T.laid, high: S.frontStages[0]!.top },
  ]),
];

const onLevel = (x: number, z: number, level: Level, less = 0): boolean => x > level.x[0] + less && x < level.x[1] - less && z > level.z[0] + less && z < level.z[1] - less;
const isBox = (x: number, z: number, fromX: number, toX: number, half: number, middle = 0): boolean => x > fromX && x < toX && Math.abs(z - middle) < half;

export function isOpenEdge(level: Level, x: number, z: number, metres = 0.4): boolean {
  if (level === S.court && x < court.from + metres && Math.abs(z) < terrace.side) return true;
  if (level.x[0] > T.rim.at && Math.abs(z) < T.stair.half + T.stair.wall + metres && x < level.x[0] + T.landings.long) return true;
  return flightsOf.some(({ axis, edge, middle, half, low, high, sign, count, deep }) => {
    const [out, across] = axis === 'x' ? [x, z] : [z, x];
    const joins = Math.abs(level.top - high) < 0.01 ? edge : Math.abs(level.top - low) < 0.01 ? edge + sign * count * deep : NaN;
    return Math.abs(out - joins) < metres && Math.abs(across - middle) < half;
  });
}
const flightAt = (x: number, z: number, { axis, edge, sign, count, deep, middle, half, low, high }: Flight): number => {
  const [out, across] = axis === 'x' ? [x, z] : [z, x];
  const past = sign * (out - edge);
  return Math.abs(across - middle) < half && past > -0.01 && past < count * deep ? low + ((high - low) * (count - Math.max(0, Math.floor(past / deep)))) / (count + 1) : -Infinity;
};

export interface Seat {
  readonly at: readonly [ahead: number, aside: number];
  readonly low: number;
  readonly isAlong: boolean;
  readonly faces: readonly [ahead: number, aside: number];
  readonly isOpenBehind?: false;
}

const walkBays = Math.round((T.walk.to - T.walk.from) / T.walk.pitch);
export const walkSeats: readonly Seat[] = [1, -1].flatMap((sign) =>
  Array.from({ length: walkBays }, (_, bay) => bay).flatMap((bay): readonly Seat[] => {
    const x = T.walk.from + (bay + 0.5) * T.walk.pitch;
    return [{ at: [x, sign * (T.walk.outer - 0.35)] as const, low: T.court.top + T.walk.floor, isAlong: true, faces: [0, -sign], isOpenBehind: false }, ...(bay % 2 === 1 ? [{ at: [x, sign * (T.walk.inner + 0.35)] as const, low: T.court.top + T.walk.floor, isAlong: true, faces: [0, sign] as const, isOpenBehind: false as const }] : [])];
  }),
);
export const summitSeats: readonly Seat[] = [
  ...walkSeats,
  ...[9, 0, -9].map((z): Seat => ({ at: [-45.9, z], low: terrace.top, isAlong: false, faces: [-1, 0] })),
  ...T.shelters.at.map(([x, z]): Seat => ({ at: [x, z + Math.sign(z) * 1.6], low: (x > 0 ? S.frontStages : S.backStages)[0]!.top, isAlong: true, faces: [0, Math.sign(z)] })),
  ...[1, -1].flatMap((sign) => [-28, -18].map((x): Seat => ({ at: [x, sign * 55.6], low: S.backStages[0]!.top, isAlong: true, faces: [0, sign] }))),
  ...[-5.4, 9.4].map((x): Seat => ({ at: [x, -45.6], low: S.dance.top, isAlong: true, faces: [0, -1], isOpenBehind: false })),
  { at: [-5.6, 39.4], low: S.pagoda.top, isAlong: false, faces: [-1, 0] },
];
const seatsWith = madeOnce((landings: readonly Level[]): readonly Seat[] => [...summitSeats, ...landings.map(({ x, z, top }): Seat => ({ at: [x[1] - 1.4, (z[0] + z[1]) / 2 + Math.sign(z[0]) * 1.5], low: top, isAlong: false, faces: [1, 0] }))]);
export const seatsOf = ({ landings }: Pick<Temple, 'landings'>): readonly Seat[] => seatsWith(landings);

function seatAt(x: number, z: number, seats: readonly Seat[]): number {
  const { half, deep, tall } = T.bench;
  let top = -Infinity;
  for (const { at, low, isAlong } of seats) {
    const [ahead, aside] = [Math.abs(x - at[0]), Math.abs(z - at[1])];
    if (ahead < (isAlong ? half : deep) && aside < (isAlong ? deep : half)) top = Math.max(top, low + tall);
  }
  return top;
}

export const walkColumns: readonly (readonly [number, number])[] = [1, -1].flatMap((sign) => Array.from({ length: walkBays + 1 }, (_, bay) => bay).flatMap((bay) => [T.walk.inner, T.walk.outer].map((z) => [T.walk.from + bay * T.walk.pitch, sign * z] as const)));

export interface SmallShrine {
  readonly at: readonly [ahead: number, aside: number];
  readonly low: number;
  readonly faces: readonly [ahead: number, aside: number];
}

const smallShrinesWith = madeOnce((landings: readonly Level[]): readonly SmallShrine[] => [
  ...T.shrines.at.map(([x, z]): SmallShrine => ({ at: [x, z], low: T.laid, faces: [0, -Math.sign(z)] })),
  ...landings.map(({ x, z, top }): SmallShrine => ({ at: [x[0] + 2.9, Math.sign(z[0]) * 13.2], low: top, faces: [0, -Math.sign(z[0])] })),
]);
export const smallShrinesOf = ({ landings }: Pick<Temple, 'landings'>): readonly SmallShrine[] => smallShrinesWith(landings);

export const toriiOnStair: readonly { readonly at: number; readonly scale: number }[] = [
  ...T.torii.great.map((at) => ({ at, scale: T.torii.greatScale })),
  ...Array.from({ length: Math.round((T.torii.rowTo - T.torii.rowFrom) / T.torii.rowEvery) + 1 }, (_, index) => ({ at: T.torii.rowFrom + index * T.torii.rowEvery, scale: T.torii.rowScale })),
];
const pillarOf = (scale_: number): { readonly side: number; readonly reach: number } => ({ side: TORII.footApart * scale_, reach: TORII.pillarRadius * 1.3 * scale_ });

export function lampsOf(temple: Temple): readonly { readonly foot: Vec3; readonly up: Vec3 }[] {
  const { treads, landings } = temple;
  const onStair = treads.filter((_, index) => index > 5 && index < treads.length - 6 && index % T.lamp.everyTreads === 8)
    .filter(({ from, to }) => !landings.some(({ x }) => from > x[0] - 0.2 && to < x[0] + T.landings.long + 0.2) && !toriiOnStair.some(({ at }) => Math.abs(at - from) < 1.3))
    .flatMap(({ from, to, top }) => [1, -1].map((sign): Vec3 => [(from + to) / 2, top + T.stair.wallTall, sign * (T.stair.half + T.stair.wall / 2)]));
  const onCourts = T.lamps.map(([x, z]): Vec3 => [x, x > court.to ? T.laid : court.top, z]);
  return [...onCourts, ...onStair].map((at) => {
    const foot = templePlace(temple, at);
    return { foot, up: normalize(foot) };
  });
}

const NONE = -Infinity;
const isRound = (x: number, z: number, atX: number, atZ: number, reach: number): boolean => (x - atX) ** 2 + (z - atZ) ** 2 < reach * reach;

function railAt(x: number, z: number, level: Level): number {
  const { half, tall } = T.rail;
  return onLevel(x, z, level) && !onLevel(x, z, level, 2 * half) && !isOpenEdge(level, x, z) ? level.top + tall : NONE;
}

function smallShrineAt(x: number, z: number, { at, low, faces }: SmallShrine): number {
  const [dx, dz] = [x - at[0], z - at[1]];
  const [front, side] = [dx * faces[0] + dz * faces[1], Math.abs(dz * faces[0] - dx * faces[1])];
  const { half, deep, base, tall, gate, gateScale } = T.shrines;
  const { side: apart, reach } = pillarOf(gateScale);
  if (Math.hypot(front - gate, side - apart) < reach + 0.05) return low + 3;
  if (side < half && Math.abs(front) < deep) return low + base + tall;
  return side < half + 0.45 && Math.abs(front) < deep + 0.6 ? low + base * (front > deep + 0.3 ? 0.5 : 1) : NONE;
}

function inGiantBase(x: number, z: number): boolean {
  const { at, turn, base: { half } } = T.giant;
  const [dx, dz, cos, sin] = [x - at[0], z - at[1], Math.cos(turn), Math.sin(turn)];
  return Math.abs(dx * cos + dz * sin) < half[0] && Math.abs(dz * cos - dx * sin) < half[1];
}

const plinthReach = Math.max(...T.guardians.slabs.map(({ half }) => half * Math.hypot(1, T.guardians.slabWide)));

function plinthAt(x: number, z: number): number {
  const { at, turn, slabs, slabWide } = T.guardians;
  return at.reduce((top, [atX, atZ]) => {
    if (!isRound(x, z, atX, atZ, plinthReach)) return top;
    const [dx, dz, cos, sin] = [x - atX, z - atZ, Math.cos(turn), -Math.sign(atZ) * Math.sin(turn)];
    const [front, side] = [Math.abs(dx * cos + dz * sin), Math.abs(dz * cos - dx * sin)];
    return slabs.reduce((high, { low, half, tall }) => (front < half && side < half * slabWide ? Math.max(high, T.laid + low + tall + STONE_SHAPES.paving.deep) : high), top);
  }, NONE);
}

function standsAt(x: number, z: number, isBare: boolean): number {
  let top = NONE;
  const raise = (height: number): void => {
    if (height > top) top = height;
  };
  if (!isBare) for (const [atX, atZ] of T.lamps) if (isRound(x, z, atX, atZ, T.lamp.reach)) raise((atX > court.to ? T.laid : court.top) + T.lamp.tall);
  raise(plinthAt(x, z));
  if (inGiantBase(x, z)) raise(T.laid + T.giant.base.tall);
  const { inner, outer, reach: walkReach } = T.walk;
  const isInWalk = Math.abs(Math.abs(z) - (inner + outer) / 2) < (outer - inner) / 2 + walkReach + 0.06;
  if (!isBare && isInWalk) for (const [atX, atZ] of walkColumns) if (isRound(x, z, atX, atZ, T.walk.reach + 0.06)) raise(court.top + T.walk.tall);
  for (const [atX, atZ] of T.tower.at) if (isBox(x, z, atX - T.tower.half, atX + T.tower.half, T.tower.half, atZ)) raise(T.tower.tall + 3);
  const [pagodaX, pagodaZ] = [Math.abs(x - T.pagoda.at[0]), Math.abs(z - T.pagoda.at[1])];
  const pagoda = Math.max(pagodaX, pagodaZ);
  if (pagoda < T.pagoda.base) raise(S.pagoda.top + Math.min(0.6, (Math.floor((T.pagoda.base - pagoda) / 0.32) + 1) * 0.17));
  if (pagoda < T.pagoda.half) raise(24);
  const { dance, shelters } = T;
  const [danceX, danceZ] = [Math.abs(x - dance.at[0]), Math.abs(z - dance.at[1])];
  const stage = Math.max(danceX, danceZ);
  if (stage < dance.half + 1.1) raise(S.dance.top + Math.min(dance.floor, (Math.floor((dance.half + 1.1 - stage) / 0.3) + 1) * 0.175));
  if (!isBare && stage < dance.half + 1.1 && danceColumns.some(([atX, atZ]) => isRound(x, z, atX, atZ, dance.column + 0.06))) raise(S.dance.top + dance.floor + dance.tall);
  if (!isBare) for (const [atX, atZ] of shelters.at) {
    const [out, across] = [Math.abs(x - atX), Math.abs(z - atZ)];
    if (Math.abs(out - shelters.half) < shelters.column + 0.06 && Math.abs(across - shelters.half) < shelters.column + 0.06) raise(shelters.tall + 0.6);
  }
  return top;
}

export const danceColumns: readonly (readonly [number, number])[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].filter((z) => x !== 0 || z !== 0).filter((z) => !(x === 0 && z === 1)).map((z) => [T.dance.at[0] + x * (T.dance.half - 0.4), T.dance.at[1] + z * (T.dance.half - 0.4)] as const));

export const isRimOpen = (x: number, z: number): boolean => (x > 0 && Math.abs(z) < T.rim.opens) || [...S.backStages, ...S.frontStages].some((level) => onLevel(x, z, level, -0.2));

function builtAt(temple: Temple, x: number, z: number, isBare = false): number {
  let top: number = NONE;
  const raise = (height: number): void => {
    if (height > top) top = height;
  };
  const out = Math.hypot(x, z);
  if (out < T.rim.at + T.rim.half) raise(T.laid);
  for (const level of levelsOf(temple)) {
    if (!onLevel(x, z, level)) continue;
    raise(level.top);
    if (!isBare) raise(railAt(x, z, level));
  }
  for (const flight of flightsOf) raise(flightAt(x, z, flight));
  for (const shrine of smallShrinesOf(temple)) if (Math.abs(x - shrine.at[0]) + Math.abs(z - shrine.at[1]) < 9) raise(smallShrineAt(x, z, shrine));
  raise(seatAt(x, z, seatsOf(temple)));
  raise(stairAt(temple, x, z));
  if (out > T.reach + 8) return top;
  for (const sign of [1, -1]) if (isBox(x, sign * z, T.walk.from - 0.8, T.walk.to + 0.8, (T.walk.outer - T.walk.inner) / 2 + 0.8, (T.walk.outer + T.walk.inner) / 2)) raise(court.top + T.walk.floor);
  raise(standsAt(x, z, isBare));
  if (Math.abs(out - T.rim.at) < T.rim.half && !isRimOpen(x, z)) raise(T.rim.tall);
  return top;
}

function stairAt({ treads, landings: opened }: Temple, x: number, z: number): number {
  const { half, wall, wallTall } = T.stair;
  const across = Math.abs(z);
  if (across > half + wall || x > treads[0]!.from || x < treads.at(-1)!.to) return -Infinity;
  let [low, high] = [0, treads.length - 1];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (x < treads[middle]!.to) low = middle + 1;
    else high = middle;
  }
  const { top } = treads[low]!;
  const isLanding = across > half && opened.some((level) => x > level.x[0] && x < level.x[0] + T.landings.long && Math.sign(z) === Math.sign(level.z[0]));
  const isPillar = toriiOnStair.some(({ at, scale: size }) => Math.hypot(x - at, across - pillarOf(size).side) < pillarOf(size).reach);
  return isPillar ? top + 6 : across > half && !isLanding ? top + wallTall : top + STONE_SHAPES.paving.deep;
}

function topAt(temple: Temple, direction: Vec3, isBare: boolean): number {
  if (dot(direction, temple.up) < Math.cos((MOUNT.reach + 2) / PLANET.radius)) return NONE;
  const [x, z] = onTemple(temple, direction);
  const outside = summitRadius + builtAt(temple, x, z, isBare);
  if (Math.hypot(x, z) > T.reach) return outside;
  const { shrine } = temple;
  const base = length(shrine.floor);
  const [front, , side] = inShrine(shrine, scale(direction, base / dot(direction, shrine.up)));
  const hall = inHallFootprint(front, side) ? (isBare ? shrineFloorAt : shrineTopAt)(front, side) : NONE;
  return Math.max(outside, hall === NONE ? hall : (base + hall) / dot(direction, shrine.up));
}

type HeightOver = (temple: Temple, direction: Vec3) => number;

function lastAsked(heightOver: HeightOver): HeightOver {
  let last: { readonly temple: Temple; readonly direction: Vec3; readonly height: number } | undefined;
  return (temple, direction) => {
    if (last?.direction !== direction || last.temple !== temple) last = { temple, direction, height: heightOver(temple, direction) };
    return last.height;
  };
}

export const templeTopAt = lastAsked((temple, direction) => topAt(temple, direction, false));

export const templeFloorAt = lastAsked((temple, direction) => topAt(temple, direction, true));

export function templeLidAt(temple: Temple, direction: Vec3): number {
  const { summit, stair } = T.lid;
  if (dot(direction, temple.up) < Math.cos(stair.ends / summitRadius)) return NONE;
  const [x, z] = onTemple(temple, direction);
  const overSummit = summit.over * (1 - smoothstep(summit.full, summit.ends, Math.hypot(x, z)));
  const overStair = x > 0 ? stair.over * (1 - smoothstep(stair.half, stair.halfEnds, Math.abs(z))) * (1 - smoothstep(stair.full, stair.ends, x)) : 0;
  const over = Math.max(overSummit, overStair);
  return over > 0 ? over : NONE;
}

export function withGalleries(work: Timberwork, temple: Temple | undefined): Timberwork {
  if (!temple) return work;
  return { ...work, decks: [...work.decks, ...hallDecks(temple.shrine)], sites: [...work.sites, { middle: temple.shrine.floor, reach: SHRINE.hallReach + 3, first: 0, firstFine: 0, end: 0, endFar: 0, firstBoard: 0, endBoard: 0 }] };
}

export function templeView(temple: Temple): { readonly at: Vec3; readonly toward: Vec3 } {
  return { at: normalize(templePlace(temple, [T.door + 23, 0, 0])), toward: normalize(templePlace(temple, [T.hall, 0, 0])) };
}

export function templeHallView({ shrine: { floor, front, up, side } }: Temple): { readonly at: Vec3; readonly toward: Vec3 } {
  const { hall, view: stands } = SHRINE;
  return { at: add(floor, add(scale(front, hall.front - stands.insideDoor), add(scale(up, stands.up), scale(side, stands.aside)))), toward: scale(front, -1) };
}

export function templeGrounds(temple: Temple): readonly { readonly up: Vec3; readonly radius: number }[] {
  const radius = 1.5;
  const covered = (from: number, to: number, low: number, high: number): readonly (readonly [number, number])[] => {
    const [along, across] = [from + radius, low + radius];
    const [columns, rows] = [Math.ceil((to - from - 2 * radius) / 2), Math.ceil((high - low - 2 * radius) / 2)].map((count) => Math.max(0, count)) as [number, number];
    return Array.from({ length: (columns + 1) * (rows + 1) }, (_, index) => [along + (columns && ((index % (columns + 1)) * (to - from - 2 * radius)) / columns), across + (rows && (Math.floor(index / (columns + 1)) * (high - low - 2 * radius)) / rows)] as const);
  };
  const boxes = [
    ...levelsOf(temple).map(({ x, z }) => [...x, ...z] as const),
    ...flightsOf.map(({ axis, edge, sign, count, deep, middle, half }) => {
      const [near, far] = [Math.min(edge, edge + sign * count * deep), Math.max(edge, edge + sign * count * deep)];
      return axis === 'x' ? ([near, far, middle - half, middle + half] as const) : ([middle - half, middle + half, near, far] as const);
    }),
    [T.court.to, 38, -13, 13] as const,
    [38, temple.treads[0]!.from, -T.stair.half - 0.4, T.stair.half + 0.4] as const,
    ...T.tower.at.map(([x, z]) => [x - 3, x + 3, z - 3, z + 3] as const),
    [T.giant.at[0] - 4, T.giant.at[0] + 4, T.giant.at[1] - 3.2, T.giant.at[1] + 3.2] as const,
    ...smallShrinesOf(temple).map(({ at: [x, z] }) => [x - 2.2, x + 2.2, z - 2.2, z + 2.2] as const),
    ...T.shrines.at.map(([x, z]) => [x - 1.6, x + 1.6, z - Math.sign(z) * 6 - 4, z - Math.sign(z) * 6 + 4] as const),
  ];
  return boxes.flatMap(([from, to, low, high]) => covered(from, to, low, high)).map(([x, z]) => ({ up: normalize(templePlace(temple, [x, 0, z])), radius }));
}

function isMassAt(temple: Temple, point: Vec3): boolean {
  const direction = normalize(point);
  const height = length(point) - summitRadius;
  const [x, z] = onTemple(temple, direction);
  if (height < T.laid - 0.1 && Math.hypot(x, z) < T.rim.at) return true;
  if (levelsOf(temple).some((level) => onLevel(x, z, level) && height < level.top - 0.1 && height > level.top - 0.6)) return true;
  if ((onLevel(x, z, S.court) || onLevel(x, z, S.terrace)) && height < S.court.top - 0.1) return true;
  if (T.tower.at.some(([atX, atZ]) => isBox(x, z, atX - T.tower.half, atX + T.tower.half, T.tower.half, atZ)) && height < T.tower.tall) return true;
  if (Math.max(Math.abs(x - T.pagoda.at[0]), Math.abs(z - T.pagoda.at[1])) < T.pagoda.half && height < S.pagoda.top + T.pagoda.tier * T.pagoda.tiers) return true;
  if (inGiantBase(x, z) && height < T.laid + T.giant.base.tall - 0.1) return true;
  const walkRoof = T.court.top + T.walk.tall;
  return Math.abs(Math.abs(z) - (T.walk.inner + T.walk.outer) / 2) < 3.4 && x > T.walk.from - 1 && x < T.walk.to + 1 && height > walkRoof && height < walkRoof + 1;
}

export function sightInTemple(open: Sight, temple: Temple | undefined): Sight {
  if (!temple) return open;
  const clearShare = (from: Vec3, to: Vec3): number => {
    const share = open.clearShare(from, to);
    if (dot(normalize(from), temple.up) < Math.cos((T.reach + 25) / summitRadius)) return share;
    const metres = length([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
    const steps = Math.ceil((metres * share) / 0.35);
    for (let step = 1; step <= steps; step++) {
      const along = (step / steps) * share;
      if (isMassAt(temple, [0, 1, 2].map((axis) => from[axis]! + (to[axis]! - from[axis]!) * along) as unknown as Vec3)) return along;
    }
    return share;
  };
  return { clearShare, clear: (from, to) => clearShare(from, to) === 1 };
}

export const isHallWall = (temple: Temple, point: Vec3): boolean => isWallOf(inShrine(temple.shrine, point));
