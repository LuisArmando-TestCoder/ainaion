/** @central The stone of the roots as one formula: above zero in stone, below in air, about a metre for every metre. Each root is a round line cut level on top where one can walk, neighbours flow into one another, the thin threads of the net are joined among themselves first so that a fork stays a fork and not a lump, and the land over every broad root is kept open so that nothing blocks the way. Towards the sides of its box it settles into the level plain, so that the land beyond goes on from it without a step. The skin, the ground under the feet and the planting all come from this formula. `isInRift` is true for whoever stands well under the rim, from the way in to the great cave under the deep. */
import { BARE_WALL, roughened, ruggedAt } from './bare-wall.ts';
import { metresAtPass } from './pass-metres.ts';
import { GORGE, gorgeStone, intoWall, plainAt } from './gorge.ts';
import { saltShare } from './salar.ts';
import { gradientNoise3, smoothMax, smoothMin } from '../noise.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { RIFT, riftAir, riftIntoRoots } from './rift.ts';
import { riftAdditions } from './rift-additions.ts';
import { type DensityField, densityField, type Plain } from '../density/density-field.ts';
import { CAVE_MOUTH, mouthRock } from '../cave/cave-mouth.ts';
import { GREAT_CAVE, greatAir } from './great-cave.ts';
import { RIFT_RIVER, CAVE_RIVER } from './cave-rivers.ts';
import { floorUnder, planRoots, type Root, type RootPlan, ROOTS, type Spot } from './root-plan.ts';

export const ROOT_STONE = {
  cell: 8,
  joins: 4.2,
  fuses: 9,
  stoutAt: 4.5,
  levels: 1.1,
  clears: { wide: 0.85, most: 6, middle: 3.6, soft: 1.8 },
  lawnRough: { metres: 7, by: 0.3 },
  far: 7,
  roughWithin: 4,
  streamWithin: 18,
  cavesUnder: -163,
  bounds: { min: [-520, -172, -560], max: [520, 192, 860] },
  core: { min: [-212, -172, -62], max: [212, 188, 352] },
  meetsLand: [42, 86],
  dam: 74,
  riftUnder: 12,
  approach: { half: 7, long: 30 },
} as const;

const FLOATS = 11;

export interface RootShape {
  readonly plan: RootPlan;
  readonly bounds: { readonly min: Spot; readonly max: Spot };
  readonly stone: (x: number, y: number, z: number) => number;
  readonly techniqueIn: DensityField['techniqueIn'];
}

interface Pieces {
  readonly numbers: Float64Array;
  readonly rootOf: Int32Array;
  readonly cells: Map<number, Int32Array>;
}

const keyOf = (x: number, y: number, z: number): number => (x + 64) + (y + 64) * 256 + (z + 64) * 65536;

function pieced(roots: readonly Root[]): Pieces {
  const { cell, far } = ROOT_STONE;
  const count = roots.reduce((sum, { points }) => sum + points.length - 1, 0);
  const numbers = new Float64Array(count * FLOATS);
  const rootOf = new Int32Array(count);
  const cells = new Map<number, number[]>();
  let piece = 0;
  roots.forEach(({ points, lawn }, root) => {
    for (let index = 1; index < points.length; index++, piece++) {
      const [from, to] = [points[index - 1]!, points[index]!];
      const along = [0, 1, 2].map((axis) => to.at[axis]! - from.at[axis]!);
      const square = along.reduce((sum, metres) => sum + metres * metres, 0);
      numbers.set([...from.at, ...along, 1 / Math.max(1e-6, square), from.girth, to.girth - from.girth, lawn ?? 9, 0], piece * FLOATS);
      rootOf[piece] = root;
      const reach = Math.max(from.girth, to.girth) + far;
      const over = lawn === undefined ? reach : Math.max(reach, ROOT_STONE.clears.middle + ROOT_STONE.clears.most + reach);
      const low = [0, 1, 2].map((axis) => Math.floor((Math.min(from.at[axis]!, to.at[axis]!) - reach) / cell));
      const high = [0, 1, 2].map((axis) => Math.floor((Math.max(from.at[axis]!, to.at[axis]!) + (axis === 1 ? over : reach)) / cell));
      for (let k = low[2]!; k <= high[2]!; k++) for (let j = low[1]!; j <= high[1]!; j++) for (let i = low[0]!; i <= high[0]!; i++) {
        const key = keyOf(i, j, k);
        const kept = cells.get(key);
        if (kept) kept.push(piece);
        else cells.set(key, [piece]);
      }
    }
  });
  return { numbers, rootOf, cells: new Map([...cells].map(([key, list]) => [key, Int32Array.from(list)])) };
}

export const metresInside = (x: number, z: number): number => {
  const { min, max } = ROOT_STONE.bounds;
  return Math.min(x - min[0], max[0] - x, z - min[2], max[2] - z);
};

const RIM_PLAIN: Plain = {
  holds: ({ min, max }) => (['min', 'max'] as const).some((end) => [0, 2].some((axis) => (end === 'min' ? max[axis]! - ROOT_STONE.bounds.min[axis]! : ROOT_STONE.bounds.max[axis]! - min[axis]!) < ROOT_STONE.meetsLand[0])),
  heightAt: plainAt,
};

export const isInRift = ([x, y, z]: Spot): boolean => metresInside(x, z) > 0 && y < plainAt(x, z) - ROOT_STONE.riftUnder;

function bentIntoCave(air: number, x: number, y: number, z: number): number {
  const { from, to, over, shutAt } = CAVE_MOUTH.bends;
  const share = smoothstep(from, to, z) * (1 - smoothstep(...over, y));
  if (share === 0) return air;
  return air + (Math.max(-ROOT_STONE.far, Math.min(-mouthRock(x, y), shutAt - z)) - air) * share;
}

export function shapeRoots(plan: RootPlan = planRoots(), additions = riftAdditions()): RootShape {
  const { cell, joins, fuses, stoutAt, levels, clears, lawnRough, far, bounds, dam } = ROOT_STONE;
  const { numbers, rootOf, cells } = pieced(plan.roots);
  const [across, , ahead] = metresAtPass(plan.pass);
  const hasLawn = plan.roots.map(({ lawn }) => lawn !== undefined);
  const isBroad = plan.roots.map(({ kind }) => kind === 'way' || kind === 'strand');
  const isLimb = plan.roots.map(({ kind }) => kind === 'limb' || kind === 'link');
  const walls = (x: number, y: number, z: number, rugged: number): number => {
    const stone = gorgeStone(x, y, z, intoWall(x, y, z));
    return y > GORGE.rim - GORGE.lip && saltShare(x, z) === 1 ? stone : roughened(stone, rugged);
  };
  const { approach } = ROOT_STONE;
  const endAt = ROOTS.heart[1] + ROOTS.end;

  const metresFrom = (x: number, y: number, z: number, rugged: number, lawnRugged: number, torn: number): number => {
    const near = cells.get(keyOf(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)));
    const foamed = torn > -far ? smoothMax(-walls(x, y, z, rugged), torn, GREAT_CAVE.blends.stone) : -walls(x, y, z, rugged);
    if (!near) return Math.min(far, foamed);
    let [broad, other, open, great]: [number, number, number, number] = [far, Math.min(far, foamed), far, far];
    let index = 0;
    while (index < near.length) {
      const root = rootOf[near[index]!]!;
      let [best, cut, over, stout] = [Infinity, -Infinity, Infinity, 1];
      for (; index < near.length && rootOf[near[index]!] === root; index++) {
        const at = near[index]! * FLOATS;
        const [px, py, pz] = [x - numbers[at]!, y - numbers[at + 1]!, z - numbers[at + 2]!];
        const [dx, dy, dz] = [numbers[at + 3]!, numbers[at + 4]!, numbers[at + 5]!];
        const share = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) * numbers[at + 6]!));
        const [ox, oy, oz] = [px - dx * share, py - dy * share, pz - dz * share];
        const girth = numbers[at + 7]! + numbers[at + 8]! * share;
        const metres = Math.sqrt(ox * ox + oy * oy + oz * oz) - girth;
        const lawn = girth * numbers[at + 9]!;
        if (metres < best) [best, cut, stout] = [metres, oy - lawn, Math.min(1, girth / stoutAt)];
        if (!isBroad[root]) continue;
        const above = oy - lawn - clears.middle;
        over = Math.min(over, Math.sqrt(ox * ox + oz * oz + above * above * (above > 0 ? 1 : 1.2)) - Math.min(girth * clears.wide, clears.most));
      }
      if (hasLawn[root]) best = smoothMax(best + rugged * stout * smoothstep(0.4, -1.4, cut), cut + lawnRugged, levels);
      else best += rugged * stout;
      if (isBroad[root]) {
        broad = smoothMin(broad, best, joins);
        open = Math.min(open, over);
      } else if (isLimb[root]) great = smoothMin(great, best, fuses);
      else other = smoothMin(other, best, fuses);
    }
    return smoothMin(smoothMin(broad, open < far ? smoothMax(other, -open, clears.soft) : other, joins), great, fuses);
  };

  const openAt = (x: number, z: number): boolean => Math.abs(x) < 9 && z > RIFT.backedTo && z < RIFT.opensTo + 6;
  const outlineOf = (x: number, y: number, z: number, rugged: number, lawnRugged: number): number => {
    const dry = floorUnder(x, z);
    const floor = Math.abs(y - dry) > ROOT_STONE.streamWithin ? dry : RIFT_RIVER.bed(dry, x, z);
    const torn = greatAir(x, y, z);
    const met = metresFrom(x, y, z, rugged, lawnRugged, torn + rugged);
    const clear = z > endAt - approach.long ? Math.min(approach.half - Math.hypot(x - plan.pass[0], y - plan.pass[1] - approach.half / 2), z - endAt + approach.long) : -far;
    const roots = clear > -4 ? smoothMax(met, clear, 2) : met;
    const ground = (y - floor) * 0.86 + lawnRugged * 2 + 0.5 * rugged * smoothstep(floor + 6, floor + 20, y);
    const wall = z > endAt - 24 ? Math.max(endAt + 2 - z, z - endAt - dam) + 3 * rugged + Math.max(0, y - floor - 34) * 0.4 : far;
    const earth = smoothMin(ground, wall, 6);
    const whole = smoothMin(roots, torn > -far ? smoothMax(earth, torn + 0.5 * rugged, GREAT_CAVE.blends.stone) : earth, 5.5);
    if (openAt(x, z)) return riftIntoRoots(x, y - RIFT.sunk, z, smoothMax(whole, riftAir(x, y - RIFT.sunk, z), 0.5));
    return bentIntoCave(whole, (x - plan.pass[0]) * across, y - plan.pass[1], (z - plan.pass[2]) * ahead);
  };
  const smooth = (x: number, y: number, z: number): number => outlineOf(x, y, z, 0, 0);
  const bumps = { rugged: 0, lawn: 0 };
  const bumpy = (x: number, y: number, z: number): number => outlineOf(x, y, z, bumps.rugged, bumps.lawn);
  const roughStone = (x: number, y: number, z: number): number => {
    const plain = smooth(x, y, z);
    if (Math.abs(plain) > ROOT_STONE.roughWithin) return -plain;
    const uneven = y > GORGE.rim - GORGE.lip ? 1 - saltShare(x, z) : 1;
    if (uneven === 0) return -plain;
    bumps.rugged = uneven * ruggedAt(x, y, z);
    bumps.lawn = uneven * lawnRough.by * gradientNoise3(x / lawnRough.metres, 0.5, z / lawnRough.metres, BARE_WALL.noise + 3);
    return -bumpy(x, y, z);
  };
  const stone = (x: number, y: number, z: number): number => {
    const inside = metresInside(x, z);
    if (inside >= ROOT_STONE.meetsLand[1]) return roughStone(x, y, z);
    const level = plainAt(x, z) - y;
    const wild = smoothstep(...ROOT_STONE.meetsLand, inside);
    return wild === 0 ? level : level + (roughStone(x, y, z) - level) * wild;
  };
  const carved = (x: number, y: number, z: number): number => {
    const whole = stone(x, y, z);
    if (whole <= 0) return whole;
    const cavesUnder = y < ROOT_STONE.cavesUnder;
    const course = cavesUnder ? CAVE_RIVER : RIFT_RIVER;
    return cavesUnder || Math.abs(y - floorUnder(x, z)) < ROOT_STONE.streamWithin ? Math.min(whole, course.stoneLeft(x, y, z)) : whole;
  };
  const { density, techniqueIn } = densityField({ base: { name: 'rift', technique: 'volume', density: carved }, plain: RIM_PLAIN, ...additions });
  return { plan, bounds, stone: density, techniqueIn };
}
