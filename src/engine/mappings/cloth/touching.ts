/** @central What a cloth meets besides itself: the limbs of whoever wears it and whatever stands in the world. Once a step it is found which points are near enough to matter; in the small steps within only those are asked. While a limb whips through the cloth, as in a somersault, it is looked for more often. A limb is felt by `Feelers`, which are the points of the net, the middles of its threads and the middles of its squares, so a limb thinner than a square does not slip between its corners; what a middle feels moves both its ends. They lie in blocks, `start` says where each begins, so most limbs pass most of the cloth by with one question. Cloth that `strays` has been caught on the wrong side of a limb and may slip back through. A limb moves evenly from where it was to where it is, and takes the cloth along by rubbing. When a finer net takes over, its new points may lie in a limb or past its heart; `broughtOut` brings them out, and where they lie near the heart of the limb it does so on the side where the cloth is worn and not by the shortest way. The same is done to what is drawn, so no level of detail lets the body through. A body of the world is asked for its skin once a step and then stands as a plane before each point near it, so its formula is never asked in a small step. */
import { add, distanceBetween, dot, mix, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { LayeredBody } from '../collision/index.ts';
import type { Limb } from './cloth.ts';
import { CLOTH_HOLDS } from './holding.ts';

export const CLOTH_TOUCH = { looksAhead: 0.05, feels: 0.002, jumps: 0.4, looksEvery: 0.06, mostLooks: 4, sinksIn: 0.1, settlesIn: 0.25, pushes: 0.02, heart: 0.5, yields: 0.02 } as const;

export interface Rubbing {
  readonly gap: number;
  readonly friction: number;
}

export interface Feelers {
  readonly a: Int32Array;
  readonly b: Int32Array;
  readonly start: Int32Array;
}

export interface MetPlanes {
  readonly points: Int32Array;
  readonly faces: Float64Array;
}

const movedBy = ({ from, to }: Limb, travel: Vec3): Pick<Limb, 'from' | 'to'> => ({ from: add(from, travel), to: add(to, travel) });

function limbBefore(before: Limb | undefined, now: Limb, travel: Vec3): Limb {
  if (!before) return now;
  const carried = movedBy(before, travel);
  const hasJumped = Math.max(distanceBetween(carried.from, now.from), distanceBetween(carried.to, now.to)) > CLOTH_TOUCH.jumps;
  return hasJumped ? { ...now, ...movedBy(now, scale(travel, -1)) } : before;
}

interface Felt {
  readonly middles: Float64Array;
  readonly blocks: Float64Array;
}

function feltAt(at: Float64Array, { a, b, start }: Feelers): Felt {
  const middles = new Float64Array(a.length * 3);
  for (let feeler = 0; feeler < a.length; feeler++) {
    const p = a[feeler]!;
    const q = b[feeler]!;
    middles[feeler * 3] = (at[p]! + at[q]!) / 2;
    middles[feeler * 3 + 1] = (at[p + 1]! + at[q + 1]!) / 2;
    middles[feeler * 3 + 2] = (at[p + 2]! + at[q + 2]!) / 2;
  }
  const blocks = new Float64Array((start.length - 1) * 4);
  for (let block = 0; block < start.length - 1; block++) {
    const [first, last] = [start[block]! * 3, start[block + 1]! * 3];
    const heart = ((start[block]! + start[block + 1]!) >> 1) * 3;
    const x = middles[heart]!;
    const y = middles[heart + 1]!;
    const z = middles[heart + 2]!;
    let most = 0;
    for (let k = first; k < last; k += 3) most = Math.max(most, (middles[k]! - x) ** 2 + (middles[k + 1]! - y) ** 2 + (middles[k + 2]! - z) ** 2);
    blocks[block * 4] = x;
    blocks[block * 4 + 1] = y;
    blocks[block * 4 + 2] = z;
    blocks[block * 4 + 3] = Math.sqrt(most);
  }
  return { middles, blocks };
}

function asideSquare(x: number, y: number, z: number, rx: number, ry: number, rz: number, perLong: number): number {
  const along = (x * rx + y * ry + z * rz) * perLong;
  const share = along < 0 ? 0 : along > 1 ? 1 : along;
  const ax = x - rx * share;
  const ay = y - ry * share;
  const az = z - rz * share;
  return ax * ax + ay * ay + az * az;
}

function nearLine({ middles, blocks }: Felt, { start }: Feelers, [fx, fy, fz]: Vec3, [rx, ry, rz]: Vec3, reach: number): readonly number[] {
  const near: number[] = [];
  const perLong = 1 / Math.max(1e-12, rx * rx + ry * ry + rz * rz);
  for (let block = 0; block < start.length - 1; block++) {
    const within = reach + blocks[block * 4 + 3]!;
    if (asideSquare(blocks[block * 4]! - fx, blocks[block * 4 + 1]! - fy, blocks[block * 4 + 2]! - fz, rx, ry, rz, perLong) >= within * within) continue;
    for (let feeler = start[block]!; feeler < start[block + 1]!; feeler++) {
      if (asideSquare(middles[feeler * 3]! - fx, middles[feeler * 3 + 1]! - fy, middles[feeler * 3 + 2]! - fz, rx, ry, rz, perLong) < reach * reach) near.push(feeler);
    }
  }
  return near;
}

export interface Moving {
  readonly was: Limb;
  readonly now: Limb;
}

export interface MetLimb extends Moving {
  readonly near: readonly number[];
}

export const limbsMoving = (before: readonly Limb[], limbs: readonly Limb[], travel: Vec3): readonly Moving[] => limbs.map((now, index) => ({ was: limbBefore(before[index], now, travel), now }));

export const looksNeeded = (moving: readonly Moving[], travel: Vec3): number => {
  const furthest = moving.reduce((most, { was, now }) => Math.max(most, distanceBetween(add(was.from, travel), now.from), distanceBetween(add(was.to, travel), now.to)), 0);
  return Math.max(1, Math.min(CLOTH_TOUCH.mostLooks, Math.ceil(furthest / CLOTH_TOUCH.looksEvery)));
};

export function limbsMet(at: Float64Array, feelers: Feelers, moving: readonly Moving[], [start, end]: readonly [start: number, end: number], gap: number, strays: Float64Array | undefined): readonly MetLimb[] {
  const felt = feltAt(at, feelers);
  return moving.flatMap(({ was, now }) => {
    const middle = (start + end) / 2;
    const [from, to] = [mix(was.from, now.from, middle), mix(was.to, now.to, middle)];
    const swept = (Math.max(distanceBetween(was.from, now.from), distanceBetween(was.to, now.to)) * (end - start)) / 2;
    const near = nearLine(felt, feelers, from, sub(to, from), Math.max(now.radiusFrom, now.radiusTo) + swept + gap + CLOTH_TOUCH.looksAhead).filter((feeler) => !strays || Math.max(strays[feelers.a[feeler]! / 3]!, strays[feelers.b[feeler]! / 3]!) < CLOTH_HOLDS.free);
    return near.length === 0 ? [] : [{ was, now, near }];
  });
}

export function keepOffLimbs(at: Float64Array, before: Float64Array, light: Float64Array, { a, b }: Feelers, met: readonly MetLimb[], from: number, to: number, { gap, friction }: Rubbing, strays: Float64Array | undefined): void {
  for (const { was, now, near } of met) {
    const placeAt = (share: number, end: 'from' | 'to', axis: 0 | 1 | 2): number => was[end][axis] + (now[end][axis] - was[end][axis]) * share;
    const [fx, fy, fz] = [placeAt(to, 'from', 0), placeAt(to, 'from', 1), placeAt(to, 'from', 2)];
    const [rx, ry, rz] = [placeAt(to, 'to', 0) - fx, placeAt(to, 'to', 1) - fy, placeAt(to, 'to', 2) - fz];
    const [sx, sy, sz] = [fx - placeAt(from, 'from', 0), fy - placeAt(from, 'from', 1), fz - placeAt(from, 'from', 2)];
    const [ex, ey, ez] = [fx + rx - placeAt(from, 'to', 0), fy + ry - placeAt(from, 'to', 1), fz + rz - placeAt(from, 'to', 2)];
    const long = Math.max(1e-12, rx * rx + ry * ry + rz * rz);
    for (const feeler of near) {
      const p = a[feeler]!;
      const q = b[feeler]!;
      const weight = (light[p / 3]! + light[q / 3]!) / 2;
      if (weight === 0) continue;
      const x = (at[p]! + at[q]!) / 2 - fx;
      const y = (at[p + 1]! + at[q + 1]!) / 2 - fy;
      const z = (at[p + 2]! + at[q + 2]!) / 2 - fz;
      const share = Math.max(0, Math.min(1, (x * rx + y * ry + z * rz) / long));
      const ax = x - rx * share;
      const ay = y - ry * share;
      const az = z - rz * share;
      const grown = strays ? 1 - Math.min(1, Math.max(strays[p / 3]!, strays[q / 3]!)) : 1;
      const radius = (now.radiusFrom + (now.radiusTo - now.radiusFrom) * share + gap) * grown;
      const square = ax * ax + ay * ay + az * az;
      if (square >= radius * radius || square === 0) continue;
      const far = Math.sqrt(square);
      const out = Math.min(CLOTH_TOUCH.pushes, radius - far) / far;
      const nx = ax / far;
      const ny = ay / far;
      const nz = az / far;
      const dx = x + fx - (before[p]! + before[q]!) / 2 - sx - (ex - sx) * share;
      const dy = y + fy - (before[p + 1]! + before[q + 1]!) / 2 - sy - (ey - sy) * share;
      const dz = z + fz - (before[p + 2]! + before[q + 2]!) / 2 - sz - (ez - sz) * share;
      const through = dx * nx + dy * ny + dz * nz;
      const tx = dx - nx * through;
      const ty = dy - ny * through;
      const tz = dz - nz * through;
      const slid = Math.sqrt(tx * tx + ty * ty + tz * tz);
      const held = slid === 0 ? 0 : Math.min(1, (friction * out * far) / slid);
      const [mx, my, mz] = [ax * out - tx * held, ay * out - ty * held, az * out - tz * held];
      const wp = light[p / 3]! / weight;
      at[p]! += mx * wp;
      at[p + 1]! += my * wp;
      at[p + 2]! += mz * wp;
      if (p === q) continue;
      const wq = light[q / 3]! / weight;
      at[q]! += mx * wq;
      at[q + 1]! += my * wq;
      at[q + 2]! += mz * wq;
    }
  }
}

export function outerSide(at: Float64Array, sides: Float64Array, limbs: readonly Limb[]): 1 | -1 {
  let outward = 0;
  for (const { from, to, radiusFrom } of limbs) {
    const run = sub(to, from);
    for (let k = 0; k < at.length; k += 3) {
      const way = sub([at[k]!, at[k + 1]!, at[k + 2]!], from);
      const aside = sub(way, scale(run, Math.max(0, Math.min(1, dot(way, run) / Math.max(1e-12, dot(run, run))))));
      outward += ((aside[0] * sides[k]! + aside[1] * sides[k + 1]! + aside[2] * sides[k + 2]!) * radiusFrom) / (radiusFrom + dot(aside, aside));
    }
  }
  return outward < 0 ? -1 : 1;
}

export function broughtOut(at: Float64Array, sides: Float64Array, outer: 1 | -1, feelers: Feelers, limbs: readonly Limb[], gap: number, times: number): void {
  const felt = feltAt(at, feelers);
  const met = limbs.flatMap((limb) => {
    const near = nearLine(felt, feelers, limb.from, sub(limb.to, limb.from), Math.max(limb.radiusFrom, limb.radiusTo) + gap + CLOTH_TOUCH.yields);
    return near.length === 0 ? [] : [{ limb, near }];
  });
  for (let time = 0; time < times; time++) bringOut(at, sides, outer, feelers, met, gap);
}

function bringOut(at: Float64Array, sides: Float64Array, outer: 1 | -1, { a, b }: Feelers, met: readonly { readonly limb: Limb; readonly near: readonly number[] }[], gap: number): void {
  for (const { limb, near } of met) {
    const { from, to, radiusFrom, radiusTo } = limb;
    const run = sub(to, from);
    const long = Math.max(1e-12, dot(run, run));
    for (const feeler of near) {
      const p = a[feeler]!;
      const q = b[feeler]!;
      const way: Vec3 = [(at[p]! + at[q]!) / 2 - from[0], (at[p + 1]! + at[q + 1]!) / 2 - from[1], (at[p + 2]! + at[q + 2]!) / 2 - from[2]];
      const share = Math.max(0, Math.min(1, dot(way, run) / long));
      const aside = sub(way, scale(run, share));
      const radius = radiusFrom + (radiusTo - radiusFrom) * share + gap;
      const square = dot(aside, aside);
      if (square >= radius * radius) continue;
      const side = scale([sides[p]! + sides[q]!, sides[p + 1]! + sides[q + 1]!, sides[p + 2]! + sides[q + 2]!], outer / 2);
      const [over, broad] = [dot(aside, side), Math.max(0.25, dot(side, side))];
      const far = Math.sqrt(square);
      const [goes, by] = over > 0 || far > radius * CLOTH_TOUCH.heart ? [aside, (radius - far) / far] : [side, Math.min(2 * radius, Math.sqrt(over * over - broad * (square - radius * radius)) - over) / broad];
      for (let axis = 0; axis < 3; axis++) {
        at[p + axis]! += goes[axis]! * by;
        if (q !== p) at[q + axis]! += goes[axis]! * by;
      }
    }
  }
}

function rub(at: Float64Array, before: Float64Array, k: number, nx: number, ny: number, nz: number, most: number): void {
  const [dx, dy, dz] = [at[k]! - before[k]!, at[k + 1]! - before[k + 1]!, at[k + 2]! - before[k + 2]!];
  const through = dx * nx + dy * ny + dz * nz;
  const [tx, ty, tz] = [dx - nx * through, dy - ny * through, dz - nz * through];
  const slid = Math.sqrt(tx * tx + ty * ty + tz * tz);
  if (slid === 0) return;
  const held = Math.min(1, most / slid);
  at[k]! -= tx * held;
  at[k + 1]! -= ty * held;
  at[k + 2]! -= tz * held;
}

function skinAt({ outside }: LayeredBody, at: Vec3, within: number): { readonly way: Vec3; readonly metres: number } | undefined {
  const metres = outside(at, within);
  if (metres >= within) return undefined;
  const { feels } = CLOTH_TOUCH;
  const asked = within + feels;
  const slope: Vec3 = [outside([at[0] + feels, at[1], at[2]], asked) - metres, outside([at[0], at[1] + feels, at[2]], asked) - metres, outside([at[0], at[1], at[2] + feels], asked) - metres];
  const steep = Math.sqrt(dot(slope, slope));
  return steep < feels * 0.05 ? undefined : { way: scale(slope, 1 / steep), metres: (metres * feels) / Math.min(steep, feels) };
}

export function planesMet(at: Float64Array, bodies: readonly LayeredBody[], within: number): MetPlanes {
  const points: number[] = [];
  const faces: number[] = [];
  if (bodies.length === 0) return { points: new Int32Array(0), faces: new Float64Array(0) };
  const placeOf = (k: number): Vec3 => [at[k]!, at[k + 1]!, at[k + 2]!];
  const middle = placeOf(Math.floor(at.length / 6) * 3);
  let reach = 0;
  for (let k = 0; k < at.length; k += 3) reach = Math.max(reach, distanceBetween(placeOf(k), middle));
  for (const body of bodies) {
    if (body.outside(middle, reach + within) >= reach + within) continue;
    for (let k = 0; k < at.length; k += 3) {
      const here = placeOf(k);
      const met = skinAt(body, here, within);
      if (!met) continue;
      points.push(k);
      faces.push(...met.way, dot(met.way, here) - Math.max(-CLOTH_TOUCH.sinksIn, met.metres));
    }
  }
  return { points: Int32Array.from(points), faces: Float64Array.from(faces) };
}

export function keepOffPlanes(at: Float64Array, before: Float64Array, light: Float64Array, { points, faces }: MetPlanes, { gap, friction }: Rubbing): void {
  for (let index = 0; index < points.length; index++) {
    const k = points[index]!;
    if (light[k / 3] === 0) continue;
    const [nx, ny, nz] = [faces[index * 4]!, faces[index * 4 + 1]!, faces[index * 4 + 2]!];
    const short = (faces[index * 4 + 3]! + gap - at[k]! * nx - at[k + 1]! * ny - at[k + 2]! * nz) * CLOTH_TOUCH.settlesIn;
    if (short <= 0) continue;
    at[k]! += nx * short;
    at[k + 1]! += ny * short;
    at[k + 2]! += nz * short;
    rub(at, before, k, nx, ny, nz, friction * short);
  }
}

