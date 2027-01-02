/** @central A double page that lies in the world as real paper. From the moment it touches anything it is no longer a stiff plate but the thin sheet of thin-sheet.ts that nothing is sewn to, creased at its fold: its own weight lays it over whatever is under it, step, slope or blades of grass, and it keeps a little of the bow it had in its book. Feet, legs, hands and a staff are round limbs that push it out of their way; a sole that comes down on it presses it to the ground and takes it along, and what is not pressed bends up round the foot. Hard ground stops it, blades give way a little, a wall stops it sideways, water bears it and carries it on. The ground is asked once for each place of a coarse lattice and remembered, so a page that lies costs the ground nothing. A state is never changed, so time can be turned back. LOOSE_PAPER holds what the paper is like, in metres. */
import type { Capsule } from '../body/shapes.ts';
import { GRAVITY } from '../gravity/pull.ts';
import type { Pose } from '../math/pose.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { BOOK } from '../world/cave/cave-book.ts';
import { plainSpread, SPREAD_FLOATS, SPREAD_NET } from '../world/cave/page-net.ts';
import { IN_HANDS } from './book-in-hands.ts';
import type { PageBed } from './page-fall.ts';
import { PAGE_PAPER } from './page-paper.ts';
import type { RigidMotion } from './rigid/index.ts';
import { createSheet, type Sheet, type SheetState } from './thin-sheet.ts';
import type { Ground } from './walker.ts';

export const LOOSE_PAPER = {
  creased: 2,
  calms: 2.5,
  keepsBow: { open: 1, share: 0.15 },
  lies: 0.005,
  pressed: 0.001,
  lattice: 0.08,
  climbs: 0.06,
  drifts: 2,
  blades: 0.12,
  underSole: 0.55,
  soleGrips: 0.5,
  roundLimbs: 0.006,
  feels: 0.05,
  stirredBy: 0.0015,
  leaps: 0.5,
  afloat: { within: 0.04, joins: 15 },
} as const;

const { columns, rows } = SPREAD_NET;
const POINTS = SPREAD_FLOATS / 3;
const FOLD = columns / 2;
const PAGE_REACH = Math.hypot(BOOK.page.wide, BOOK.page.tall / 2) * IN_HANDS.size;

interface Patch {
  readonly origin: Vec3;
  readonly east: Vec3;
  readonly north: Vec3;
  readonly up: Vec3;
  readonly heightAt: (x: number, y: number) => number;
  readonly fallsAt: (x: number, y: number) => readonly [number, number];
}

export interface LoosePaper {
  readonly patch: Patch;
  readonly sheet: SheetState;
  readonly limbs: readonly Capsule[];
  readonly pose: Pose;
  readonly spread: Float32Array;
  readonly velocity: Vec3;
  readonly quickness: number;
  readonly isTouched: boolean;
}

export interface AroundPaper {
  readonly ground: Ground;
  readonly bed: PageBed;
  readonly gravity: number;
  readonly limbs: readonly Capsule[];
}

const flat = (): Float64Array => Float64Array.from({ length: SPREAD_FLOATS }, (_, k) => {
  const point = Math.floor(k / 3);
  return [((point % (columns + 1)) / FOLD - 1) * BOOK.page.wide, (Math.floor(point / (columns + 1)) / rows - 0.5) * BOOK.page.tall, 0][k % 3]! * IN_HANDS.size;
});

let cut: Sheet | undefined;
const paper = (): Sheet => (cut ??= createSheet({ columns, rows, wide: 2 * BOOK.page.wide * IN_HANDS.size, tall: BOOK.page.tall * IN_HANDS.size, droops: PAGE_PAPER.droops, creased: LOOSE_PAPER.creased, seam: FOLD, isSewn: false, shears: PAGE_PAPER.shears, air: PAGE_PAPER.air, calms: LOOSE_PAPER.calms }, flat(), GRAVITY));

const LEFT_AS_IT_IS = { to: flat(), rate: 0 } as const;

let bows: readonly number[] | undefined;
const bowAt = (): readonly number[] => (bows ??= ((): readonly number[] => {
  const bow = plainSpread(LOOSE_PAPER.keepsBow.open);
  return Array.from({ length: columns + 1 }, (_, column) => (column === 0 || column === columns ? 0 : (bow[(column - 1) * 3 + 2]! - 2 * bow[column * 3 + 2]! + bow[(column + 1) * 3 + 2]!) * IN_HANDS.size));
})());

function bowed(at: Float64Array): void {
  const wide = (columns + 1) * 3;
  const bends = bowAt();
  for (let row = 0; row <= rows; row++) for (let column = 1; column < columns; column++) {
    const k = row * wide + column * 3;
    const [low, high] = [row > 0 ? k - wide : k, row < rows ? k + wide : k];
    const [ux, uy, uz] = [at[k + 3]! - at[k - 3]!, at[k + 4]! - at[k - 2]!, at[k + 5]! - at[k - 1]!];
    const [vx, vy, vz] = [at[high]! - at[low]!, at[high + 1]! - at[low + 1]!, at[high + 2]! - at[low + 2]!];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    const bent = ((at[k - 3]! - 2 * at[k]! + at[k + 3]!) * nx + (at[k - 2]! - 2 * at[k + 1]! + at[k + 4]!) * ny + (at[k - 1]! - 2 * at[k + 2]! + at[k + 5]!) * nz) / size;
    const pushed = ((bends[column]! - bent) * LOOSE_PAPER.keepsBow.share) / (6 * size);
    for (const [point, share] of [[k - 3, 1], [k, -2], [k + 3, 1]] as const) {
      at[point]! += nx * pushed * share;
      at[point + 1]! += ny * pushed * share;
      at[point + 2]! += nz * pushed * share;
    }
  }
}

function patchOf(ground: Ground, origin: Vec3): Patch {
  const up = normalize(origin);
  const east = normalize(anyPerpendicular(up));
  const north = cross(up, east);
  const { lattice } = LOOSE_PAPER;
  const known = new Map<string, number>();
  const nodeAt = (i: number, j: number): number => {
    const key = `${i},${j}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    const way = normalize(add(origin, add(scale(east, i * lattice), scale(north, j * lattice))));
    const height = dot(sub(scale(way, ground.under(way).radius), origin), up);
    known.set(key, height);
    return height;
  };
  const heightAt = (x: number, y: number): number => {
    const [i, j] = [Math.floor(x / lattice), Math.floor(y / lattice)];
    const [s, t] = [x / lattice - i, y / lattice - j];
    return (nodeAt(i, j) * (1 - s) + nodeAt(i + 1, j) * s) * (1 - t) + (nodeAt(i, j + 1) * (1 - s) + nodeAt(i + 1, j + 1) * s) * t;
  };
  const half = lattice / 2;
  return { origin, east, north, up, heightAt, fallsAt: (x, y) => [(heightAt(x - half, y) - heightAt(x + half, y)) / lattice, (heightAt(x, y - half) - heightAt(x, y + half)) / lattice] };
}

const inPatch = ({ origin, east, north, up }: Patch, at: Vec3): Vec3 => {
  const off = sub(at, origin);
  return [dot(off, east), dot(off, north), dot(off, up)];
};
const turnedIn = ({ east, north, up }: Patch, way: Vec3): Vec3 => [dot(way, east), dot(way, north), dot(way, up)];
const turnedOut = ({ east, north, up }: Patch, [x, y, z]: Vec3): Vec3 => add(add(scale(east, x), scale(north, y)), scale(up, z));
const outOf = (patch: Patch, at: Vec3): Vec3 => add(patch.origin, turnedOut(patch, at));

const pointOf = (at: ArrayLike<number>, point: number): Vec3 => [at[point * 3]!, at[point * 3 + 1]!, at[point * 3 + 2]!];
const middleOf = (at: ArrayLike<number>, points: readonly number[]): Vec3 => scale(points.reduce<Vec3>((sum, point) => add(sum, pointOf(at, point)), [0, 0, 0]), 1 / points.length);
const everyPoint = Array.from({ length: POINTS }, (_, point) => point);
const columnOf = (point: number): number => point % (columns + 1);
const AT_FOLD = everyPoint.filter((point) => columnOf(point) === FOLD);
const RIGHT = everyPoint.filter((point) => columnOf(point) > FOLD);
const LEFT = everyPoint.filter((point) => columnOf(point) < FOLD);
const TOP = everyPoint.filter((point) => point >= POINTS / 2);
const FOOT = everyPoint.filter((point) => point < POINTS / 2);

function shownAs(patch: Patch, at: Float64Array): Pick<LoosePaper, 'pose' | 'spread'> {
  const middle = middleOf(at, AT_FOLD);
  const x = normalize(sub(middleOf(at, RIGHT), middleOf(at, LEFT)));
  const along = sub(middleOf(at, TOP), middleOf(at, FOOT));
  const y = normalize(sub(along, scale(x, dot(along, x))));
  const z = cross(x, y);
  const spread = new Float32Array(SPREAD_FLOATS);
  everyPoint.forEach((point) => {
    const off = sub(pointOf(at, point), middle);
    spread.set([dot(off, x) / IN_HANDS.size, dot(off, y) / IN_HANDS.size, dot(off, z) / IN_HANDS.size], point * 3);
  });
  return { pose: { at: outOf(patch, middle), turn: turnToBasis(turnedOut(patch, x), turnedOut(patch, y), turnedOut(patch, z)), size: IN_HANDS.size }, spread };
}

function laidAs(spread: Float32Array, { at, turn, size }: Pose, patch: Patch): Float64Array {
  return Float64Array.from(everyPoint.flatMap((point) => [...inPatch(patch, add(at, rotateByQuaternion(turn, scale(pointOf(spread, point), size))))]));
}

export function landedPaper(ground: Ground, pose: Pose, spread: Float32Array, { at, velocity, spin }: RigidMotion): LoosePaper {
  const patch = patchOf(ground, pose.at);
  const points = laidAs(spread, pose, patch);
  const centre = inPatch(patch, at);
  const [moves, turns] = [turnedIn(patch, velocity), turnedIn(patch, spin)];
  const pace = Float64Array.from(everyPoint.flatMap((point) => [...add(moves, cross(turns, sub(pointOf(points, point), centre)))]));
  return { patch, sheet: { at: points, pace }, limbs: [], pose, spread, velocity, quickness: Infinity, isTouched: false };
}

const isNear = ({ from, to, radiusFrom, radiusTo }: Capsule, at: Vec3): boolean => distanceBetween(mix(from, to, 0.5), at) < distanceBetween(from, to) / 2 + Math.max(radiusFrom, radiusTo) + PAGE_REACH + LOOSE_PAPER.feels;
const hasStirred = (limb: Capsule, before: Capsule | undefined): boolean => !before || Math.max(distanceBetween(limb.from, before.from), distanceBetween(limb.to, before.to)) > LOOSE_PAPER.stirredBy;

export const isStirred = ({ pose, limbs: before }: LoosePaper, limbs: readonly Capsule[]): boolean => limbs.some((limb, which) => isNear(limb, pose.at) && hasStirred(limb, before[which]));

interface MovingLimb {
  readonly before: readonly [Vec3, Vec3];
  readonly after: readonly [Vec3, Vec3];
  readonly radii: readonly [number, number];
}

const cameFrom = (limb: Capsule, before: Capsule | undefined): Capsule => (before && distanceBetween(limb.from, before.from) < LOOSE_PAPER.leaps ? before : limb);

function movingLimbs({ patch, limbs: before, pose }: LoosePaper, limbs: readonly Capsule[]): readonly MovingLimb[] {
  const placed = ({ from, to }: Capsule): readonly [Vec3, Vec3] => [inPatch(patch, from), inPatch(patch, to)];
  return limbs.flatMap((limb, which) => (isNear(limb, pose.at) ? [{ before: placed(cameFrom(limb, before[which])), after: placed(limb), radii: [limb.radiusFrom + LOOSE_PAPER.roundLimbs, limb.radiusTo + LOOSE_PAPER.roundLimbs] as const }] : []));
}

interface Contacts {
  readonly underSole: Int8Array;
  readonly soleMoves: Float64Array;
}

function keptOffLimb(at: Float64Array, { before, after, radii }: MovingLimb, done: number, smallShare: number, { underSole, soleMoves }: Contacts): void {
  const [from, to] = [mix(before[0], after[0], done), mix(before[1], after[1], done)];
  const run = sub(to, from);
  const long = dot(run, run) || 1;
  const widest = Math.max(...radii);
  const [lowX, highX, lowY, highY] = [Math.min(from[0], to[0]) - widest, Math.max(from[0], to[0]) + widest, Math.min(from[1], to[1]) - widest, Math.max(from[1], to[1]) + widest];
  const moves = scale(add(sub(after[0], before[0]), sub(after[1], before[1])), smallShare / 2);
  for (let k = 0; k < at.length; k += 3) {
    const [x, y, z] = [at[k]!, at[k + 1]!, at[k + 2]!];
    if (x < lowX || x > highX || y < lowY || y > highY) continue;
    const share = Math.max(0, Math.min(1, ((x - from[0]) * run[0] + (y - from[1]) * run[1] + (z - from[2]) * run[2]) / long));
    const radius = radii[0] + (radii[1] - radii[0]) * share;
    const [ax, ay, az] = [x - from[0] - run[0] * share, y - from[1] - run[1] * share, z - from[2] - run[2] * share];
    const far = Math.sqrt(ax * ax + ay * ay + az * az);
    if (far >= radius) continue;
    if (-az > far * LOOSE_PAPER.underSole) {
      at[k + 2] = z - az - Math.sqrt(radius * radius - ax * ax - ay * ay);
      underSole[k / 3] = 1;
      soleMoves[k] = moves[0];
      soleMoves[k + 1] = moves[1];
      continue;
    }
    const out = (radius - far) / (far || 1);
    at[k]! += ax * out;
    at[k + 1]! += ay * out;
    at[k + 2]! += az * out;
  }
}

function keptOnGround(at: Float64Array, before: Float64Array, patch: Patch, bed: PageBed, seconds: number, { underSole, soleMoves }: Contacts): boolean {
  const { lies, pressed, climbs, blades, soleGrips, afloat } = LOOSE_PAPER;
  const level = bed.water ? bed.water.radius - length(patch.origin) : -Infinity;
  const runs = bed.water ? scale(turnedIn(patch, bed.water.runs), seconds) : undefined;
  const joins = 1 - Math.exp(-afloat.joins * seconds);
  let isTouched = false;
  for (let k = 0; k < at.length; k += 3) {
    const isUnder = underSole[k / 3] === 1;
    const hard = patch.heightAt(at[k]!, at[k + 1]!);
    const ground = Math.max(hard, level) + (isUnder ? pressed : lies);
    const risen = ground - at[k + 2]!;
    const soft = risen + bed.cushion;
    if (runs && hard < level && -risen < afloat.within) {
      at[k]! += (runs[0] - at[k]! + before[k]!) * joins;
      at[k + 1]! += (runs[1] - at[k + 1]! + before[k + 1]!) * joins;
    }
    if (soft <= 0) continue;
    if (risen > climbs && hard - patch.heightAt(before[k]!, before[k + 1]!) > climbs / 2) {
      at[k] = before[k]!;
      at[k + 1] = before[k + 1]!;
      at[k + 2] = Math.max(at[k + 2]!, patch.heightAt(at[k]!, at[k + 1]!) + lies);
      continue;
    }
    const lifted = Math.max(risen, isUnder ? 0 : soft * (bed.cushion > 0 ? blades : 1));
    if (lifted <= 0) continue;
    isTouched = true;
    const [east, north] = hard < level ? [0, 0] : patch.fallsAt(at[k]!, at[k + 1]!);
    const along = lifted / (1 + east * east + north * north);
    at[k]! += east * along;
    at[k + 1]! += north * along;
    at[k + 2]! += along;
    const [x, y] = [at[k]! - before[k]!, at[k + 1]! - before[k + 1]!];
    if (isUnder) {
      at[k]! += (soleMoves[k]! - x) * soleGrips;
      at[k + 1]! += (soleMoves[k + 1]! - y) * soleGrips;
      continue;
    }
    const held = Math.min(1, (bed.friction * along * Math.sqrt(1 + east * east + north * north)) / (Math.hypot(x, y) || 1));
    at[k]! -= x * held;
    at[k + 1]! -= y * held;
  }
  return isTouched;
}

const NOWHERE = (): number => -Infinity;

function recentred(paperNow: LoosePaper, ground: Ground): LoosePaper {
  const { patch, pose, sheet } = paperNow;
  if (distanceBetween(patch.origin, pose.at) < LOOSE_PAPER.drifts) return paperNow;
  const next = patchOf(ground, pose.at);
  const moved = Float64Array.from(everyPoint.flatMap((point) => [...inPatch(next, outOf(patch, pointOf(sheet.at, point)))]));
  const pace = Float64Array.from(everyPoint.flatMap((point) => [...turnedIn(next, turnedOut(patch, pointOf(sheet.pace, point)))]));
  return { ...paperNow, patch: next, sheet: { at: moved, pace } };
}

export const wokenPaper = (paperNow: LoosePaper, ground: Ground, limbs: readonly Capsule[]): LoosePaper => {
  const { origin, east, north, up } = paperNow.patch;
  return { ...paperNow, limbs, patch: { ...patchOf(ground, origin), origin, east, north, up } };
};

const quicknessBetween = (from: Float64Array, to: Float64Array, seconds: number): number => Math.sqrt(to.reduce((sum, each, k) => sum + (each - from[k]!) ** 2, 0) / POINTS) / seconds;

export function steppedLoose(before: LoosePaper, { ground, bed, gravity, limbs }: AroundPaper, seconds: number): LoosePaper {
  const now = recentred(before, ground);
  const { patch, sheet } = now;
  const moving = movingLimbs(now, limbs);
  let isTouched = false;
  const stepped = paper().step(sheet, {
    gravity: [0, 0, -gravity],
    holds: [],
    things: [],
    floorAt: NOWHERE,
    guide: LEFT_AS_IT_IS,
    meets: (at, was, done, small) => {
      const contacts: Contacts = { underSole: new Int8Array(POINTS), soleMoves: new Float64Array(at.length) };
      bowed(at);
      moving.forEach((limb) => keptOffLimb(at, limb, done, small / seconds, contacts));
      isTouched = keptOnGround(at, was, patch, bed, small, contacts) || isTouched;
    },
  }, seconds);
  const shown = shownAs(patch, stepped.at);
  return { patch, sheet: stepped, limbs, ...shown, velocity: turnedOut(patch, scale(sub(middleOf(stepped.at, everyPoint), middleOf(sheet.at, everyPoint)), 1 / seconds)), quickness: quicknessBetween(sheet.at, stepped.at, seconds), isTouched };
}
