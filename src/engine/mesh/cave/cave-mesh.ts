/** @central The skin of the caves in square tiles, each with the light already on it. Every corner knows how deep in the caves it is, how much moss grows on it, how much of the sky it sees through the mouth, how closed in it is, the coloured light it gets from the moss around, which walls hold back, and how far it may give way to the layered shape the card pushes it by. Baked once in its own thread, so a cave full of torches costs no lamps at all when it is drawn. */
import type { Patient } from '../../math/patience.ts';
import { isCaveAir, shareInAir, type CaveFloor } from '../../world/cave/cave-floor.ts';
import type { MossTorch } from '../../world/cave/cave-life.ts';
import type { Spot } from '../../world/cave/cave-plan.ts';
import type { CaveColumn, CaveShape } from '../../world/cave/cave-shape.ts';
import { surfaceNet, type NumberBlock } from './surface-net.ts';

export const CAVE_MESH = {
  voxel: 0.5,
  tileCells: 26,
  below: 1.4,
  above: 1.8,
  lightReaches: 14,
  lightSoftens: 0.7,
  lightLifts: 0.4,
  lightScale: 1.6,
  closedNear: 0.6,
  closedFar: 1.7,
  mossCore: 1.3,
  dayReaches: 46,
  dayHalves: 9,
  dayBounces: 8,
  daySource: [0, 2.4, -6],
  trimmedFront: -0.4,
  trimmedBack: 0.1,
} as const;

export const CAVE_VERTEX_BYTES = 28;

export interface CaveTile {
  readonly centre: Spot;
  readonly radius: number;
  readonly vertices: ArrayBuffer;
  readonly triangles: Uint32Array;
}

export const CAVE_TILE_METRES = CAVE_MESH.voxel * CAVE_MESH.tileCells;

type RockOver = (x: number, z: number) => { readonly rock: (y: number) => number; readonly low: number; readonly high: number } | undefined;

export interface NetTile {
  readonly origin: Spot;
  readonly net: ReturnType<typeof surfaceNet>;
}

export function netOver(rockOver: RockOver, left: number, near: number, across: number, away: number, voxel: number): NetTile | undefined {
  const [wide, long] = [across + 2, away + 2];
  const columns = Array.from({ length: wide * long }, (_, index) => rockOver(left + (index % wide) * voxel, near + Math.floor(index / wide) * voxel));
  let [low, high] = [Infinity, -Infinity];
  for (const column of columns) {
    if (!column) continue;
    low = Math.min(low, column.low);
    high = Math.max(high, column.high);
  }
  if (low >= high) return undefined;
  const bottom = Math.floor(low / voxel) * voxel;
  const tall = Math.ceil((high - bottom) / voxel) + 2;
  const values = new Float32Array(wide * tall * long).fill(1);
  columns.forEach((column, index) => {
    if (!column) return;
    for (let up = 0; up < tall; up++) {
      const y = bottom + up * voxel;
      if (y >= column.low && y <= column.high) values[(index % wide) + up * wide + Math.floor(index / wide) * wide * tall] = column.rock(y);
    }
  });
  const block: NumberBlock = { across: wide, tall, away: long, values };
  return { origin: [left, bottom, near], net: surfaceNet(block) };
}

const byte = (share: number): number => Math.round(Math.max(0, Math.min(1, share)) * 255);
const signed = (share: number): number => Math.round(Math.max(-1, Math.min(1, share)) * 127);
export const lightByte = (light: number): number => byte(Math.sqrt(Math.max(0, light) / CAVE_MESH.lightScale));

export function gathered(torches: readonly MossTorch[]): (x: number, z: number) => readonly MossTorch[] {
  const cell = CAVE_MESH.lightReaches;
  const cells = new Map<string, MossTorch[]>();
  for (const torch of torches) {
    for (const dx of [-1, 0, 1]) {
      for (const dz of [-1, 0, 1]) {
        const key = `${Math.floor(torch.at[0] / cell) + dx},${Math.floor(torch.at[2] / cell) + dz}`;
        const kept = cells.get(key);
        if (kept) kept.push(torch);
        else cells.set(key, [torch]);
      }
    }
  }
  return (x, z) => cells.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) ?? [];
}

function columnRock(shape: CaveShape): RockOver {
  return (x, z) => {
    const column = shape.column(x, z);
    if (!column) return undefined;
    const tops = column.sections.map(({ floor, height }) => floor + height * 1.25);
    return { rock: (y) => shape.rock(column, y), low: column.floor - CAVE_MESH.below, high: Math.max(...tops) + CAVE_MESH.above };
  };
}

export interface CaveLight {
  readonly colour: Spot;
  readonly moss: number;
  readonly from: Spot;
}

export function lightOn(at: Spot, normal: Spot, torches: readonly MossTorch[], floor: CaveFloor): CaveLight {
  let [red, green, blue, moss, x, y, z] = [0, 0, 0, 0, 0, 0, 0];
  const isAir = (x: number, y: number, z: number): boolean => isCaveAir(floor, x, y, z);
  const lift = CAVE_MESH.lightLifts;
  const from: Spot = [at[0] + normal[0] * lift, at[1] + normal[1] * lift, at[2] + normal[2] * lift];
  for (const { at: torch, out, reach, power, colour } of torches) {
    const [dx, dy, dz] = [torch[0] + out[0] * lift - at[0], torch[1] + out[1] * lift - at[1], torch[2] + out[2] * lift - at[2]];
    const metres = Math.hypot(dx, dy, dz);
    if (metres >= CAVE_MESH.lightReaches) continue;
    if (reach > 0) moss = Math.max(moss, CAVE_MESH.mossCore - Math.hypot(at[0] - torch[0], at[1] - torch[1], at[2] - torch[2]) / reach);
    const facing = Math.max(0, 0.18 + 0.82 * ((dx * normal[0] + dy * normal[1] + dz * normal[2]) / Math.max(metres, 1e-3)));
    const fade = (1 - (metres / CAVE_MESH.lightReaches) ** 2) ** 2;
    const light = (power * facing * fade) / (CAVE_MESH.lightSoftens + metres * metres);
    if (light < 0.002) continue;
    const reached = shareInAir(isAir, from, [torch[0] + out[0] * lift, torch[1] + out[1] * lift, torch[2] + out[2] * lift]);
    const seen = reached >= 1 ? 1 : 0.12;
    red += colour[0] * light * seen;
    green += colour[1] * light * seen;
    blue += colour[2] * light * seen;
    const weight = (light * seen) / Math.max(metres, 1e-3);
    x += dx * weight;
    y += dy * weight;
    z += dz * weight;
  }
  const size = Math.hypot(x, y, z);
  return { colour: [red, green, blue], moss, from: size > 1e-6 ? [x / size, y / size, z / size] : normal };
}

export function dayOn(at: Spot, normal: Spot, floor: CaveFloor): number {
  const [dx, dy, dz] = [CAVE_MESH.daySource[0] - at[0], CAVE_MESH.daySource[1] - at[1], CAVE_MESH.daySource[2] - at[2]];
  const metres = Math.hypot(dx, dy, dz);
  if (metres > CAVE_MESH.dayReaches) return 0;
  const facing = Math.max(0, 0.35 + (0.65 * (dx * normal[0] + dy * normal[1] + dz * normal[2])) / metres);
  const isAir = (x: number, y: number, z: number): boolean => z < 0.5 || isCaveAir(floor, x, y, z);
  const seen = shareInAir(isAir, [at[0] + normal[0] * 0.4, at[1] + normal[1] * 0.4, at[2] + normal[2] * 0.4], CAVE_MESH.daySource, 0.6);
  return (seen >= 1 ? facing / (1 + (metres / CAVE_MESH.dayHalves) ** 2) : 0) + 0.3 * Math.exp(-metres / CAVE_MESH.dayBounces);
}

export interface Dress {
  readonly open: number;
  readonly light: CaveLight;
  readonly day: number;
  readonly depth: number;
  readonly square: number;
  readonly yields: number;
}

export function skinned({ origin, net }: NetTile, voxel: number, keeps: (at: Spot) => boolean, dress: (at: Spot, normal: Spot) => Dress): CaveTile | undefined {
  const count = net.corners.length / 3;
  const vertices = new ArrayBuffer(count * CAVE_VERTEX_BYTES);
  const metres = new Float32Array(vertices);
  const signedBytes = new Int8Array(vertices);
  const bytes = new Uint8Array(vertices);
  const kept = new Uint8Array(count);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < count; index++) {
    const at: Spot = [origin[0] + net.corners[index * 3]! * voxel, origin[1] + net.corners[index * 3 + 1]! * voxel, origin[2] + net.corners[index * 3 + 2]! * voxel];
    const normal: Spot = [net.normals[index * 3]!, net.normals[index * 3 + 1]!, net.normals[index * 3 + 2]!];
    metres.set(at, (index * CAVE_VERTEX_BYTES) / 4);
    kept[index] = keeps(at) ? 1 : 0;
    if (!kept[index]) continue;
    const { open, light, day, depth, square, yields } = dress(at, normal);
    const { colour, moss, from } = light;
    signedBytes.set([signed(normal[0]), signed(normal[1]), signed(normal[2]), signed(open * 2 - 1)], index * CAVE_VERTEX_BYTES + 12);
    bytes.set([...colour.map(lightByte), byte(Math.sqrt(day)), byte(depth), byte(moss), byte(square), byte(yields)], index * CAVE_VERTEX_BYTES + 16);
    signedBytes.set([signed(from[0]), signed(from[1]), signed(from[2]), 0], index * CAVE_VERTEX_BYTES + 24);
    for (const axis of [0, 1, 2]) {
      min[axis] = Math.min(min[axis]!, at[axis]!);
      max[axis] = Math.max(max[axis]!, at[axis]!);
    }
  }
  const triangles: number[] = [];
  for (let index = 0; index < net.triangles.length; index += 3) {
    const [a, b, c] = [net.triangles[index]!, net.triangles[index + 1]!, net.triangles[index + 2]!];
    if (kept[a] && kept[b] && kept[c]) triangles.push(a, b, c);
  }
  if (triangles.length === 0) return undefined;
  return {
    centre: [(min[0]! + max[0]!) / 2, (min[1]! + max[1]!) / 2, (min[2]! + max[2]!) / 2],
    radius: Math.hypot(max[0]! - min[0]!, max[1]! - min[1]!, max[2]! - min[2]!) / 2,
    vertices,
    triangles: new Uint32Array(triangles),
  };
}

export function* caveTilesPatiently(shape: CaveShape, floor: CaveFloor, moss: readonly MossTorch[], deepest: number, yieldsAt: (at: Spot) => number): Patient<readonly CaveTile[]> {
  const torchesNear = gathered(moss);
  const rockOver = columnRock(shape);
  const { min, max } = shape.bounds;
  const [first, leftmost] = [min[2], min[0]].map((metres) => Math.floor(metres / CAVE_MESH.voxel) * CAVE_MESH.voxel) as [number, number];
  const tiles: CaveTile[] = [];
  const back = shape.plan.gallery[2] - CAVE_MESH.trimmedBack;
  const closedIn = (at: Spot, normal: Spot, metres: number): number => {
    const column: CaveColumn | undefined = shape.column(at[0] + normal[0] * metres, at[2] + normal[2] * metres);
    return column ? Math.max(0, Math.min(1, -shape.rock(column, at[1] + normal[1] * metres) / metres)) : 0;
  };
  for (let near = first; near < max[2]; near += CAVE_TILE_METRES) {
    for (let left = leftmost; left < max[0]; left += CAVE_TILE_METRES) {
      const net = netOver(rockOver, left, near, CAVE_MESH.tileCells, CAVE_MESH.tileCells, CAVE_MESH.voxel);
      const tile = net && skinned(net, CAVE_MESH.voxel, (at) => at[2] >= CAVE_MESH.trimmedFront && at[2] <= back, (at, normal) => {
        const column = shape.column(at[0], at[2]);
        const light = lightOn(at, normal, torchesNear(at[0], at[2]), floor);
        const open = 0.45 * closedIn(at, normal, CAVE_MESH.closedNear) + 0.55 * closedIn(at, normal, CAVE_MESH.closedFar);
        return { open, light, day: dayOn(at, normal, floor), depth: (column?.depth ?? 0) / deepest, square: column?.square ?? 0, yields: yieldsAt(at) * (1 - (column?.square ?? 0)) };
      });
      if (tile) tiles.push(tile);
      yield;
    }
  }
  return tiles;
}
