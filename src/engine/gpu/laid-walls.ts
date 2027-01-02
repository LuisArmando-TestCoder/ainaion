/** @central Lays the stones of a wall for whoever stands close to it (mappings/geometry/laid-stones.ts), from the plain faces the wall is built of. `indexedWallPatiently` sorts the faces of a mesh into cells once, each cell a few metres of one kind of stone; `createLaidWalls` keeps the cells near the eye as buffers, one cell laid in a frame, the nearest first, and lets go of those left behind. The faces are the bed of mortar the stones stand on; a face another block lies flat against gets no stones, since they would look out of the joint. A cell is laid before its stones would show and its stones sink into their bed before it goes, so nothing steps in or out. Where nobody stands near a wall, nothing of this exists but the list of its cells. */
import { type Patient } from '../math/patience.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { type BondedStone, LAID_SPAN, LAID_STONES, type LaidCorner, layStones, roughSeen, type SideKind, STONE_BONDS, STONE_SHAPES, type StoneShape, stonesSeen, type WallCorner, type WallFace } from '../mappings/geometry/index.ts';
import { STONE_ORDER } from '../mesh/bridges/index.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import type { BuiltFrame } from '../world/bridges/index.ts';
import { seenBy } from '../world/in-view.ts';
import type { FrameView } from './view.ts';

export const LAID_WALLS = { cell: { ashlar: 4, bossed: 8, paving: 3 }, ahead: 1.25, keeps: 1.6, looksAgain: 0.75, facesAtOnce: 1000, goesOn: { past: 0.02, level: 0.01 }, buried: 0.98 } as const;

type LaidKind = keyof typeof STONE_BONDS;
type Mesh = Float32Array<ArrayBuffer>;

const KINDS = Object.keys(STONE_BONDS) as readonly LaidKind[];
const KIND_OF = new Map(KINDS.map((kind) => [STONE_ORDER.indexOf(kind), kind]));
const shapeOf = (kind: LaidKind): StoneShape => STONE_SHAPES[kind];
const QUAD = 6 * WORK_VERTEX_FLOATS;
const CORNERS = [0, 1, 2, 5] as const;
const FLAT = 0.003;
const WORDS = 10;

interface Plot {
  readonly mesh: Mesh;
  readonly quad: number;
  readonly along: number;
  readonly up: number;
}

interface Cell {
  readonly kind: LaidKind;
  readonly code: number;
  readonly place: Vec3;
  readonly plots: Plot[];
}

export interface IndexedWall {
  readonly cells: ReadonlyMap<string, Cell>;
}

const cornerOf = (mesh: Mesh, quad: number, nth: number): WallCorner => {
  const at = quad + CORNERS[nth]! * WORK_VERTEX_FLOATS;
  return { at: [mesh[at]!, mesh[at + 1]!, mesh[at + 2]!], normal: [mesh[at + 3]!, mesh[at + 4]!, mesh[at + 5]!], on: [mesh[at + 6]!, mesh[at + 7]!], sky: mesh[at + 8]! };
};
const quadAt = (mesh: Mesh, quad: number): readonly WallCorner[] => CORNERS.map((_, nth) => cornerOf(mesh, quad, nth));

const spanned = (corners: readonly WallCorner[], axis: 0 | 1, size: number): readonly [number, number] => {
  const values = corners.map(({ on }) => on[axis]);
  return [Math.floor(Math.min(...values) / size), Math.floor((Math.max(...values) - 1e-6) / size)];
};

const held = (value: number, [low, high]: readonly [number, number]): number => Math.min(high, Math.max(low, value));
const middleOf = (corners: readonly WallCorner[]): Vec3 => scale(corners.reduce<Vec3>((sum, { at }) => add(sum, at), [0, 0, 0]), 1 / corners.length);

function spotNear(corners: readonly WallCorner[], along: number, up: number): Vec3 {
  const weights = corners.map(({ on }) => 1 / (0.05 + Math.hypot(on[0] - along, on[1] - up) ** 2));
  const [a, b, , d] = corners as readonly [WallCorner, WallCorner, WallCorner, WallCorner];
  const [ux, uy, vx, vy] = [b.on[0] - a.on[0], b.on[1] - a.on[1], d.on[0] - a.on[0], d.on[1] - a.on[1]];
  const area = ux * vy - uy * vx;
  if (Math.abs(area) < LAID_STONES.least) return scale(corners.reduce<Vec3>((sum, { at }, nth) => add(sum, scale(at, weights[nth]!)), [0, 0, 0]), 1 / weights.reduce((sum, each) => sum + each));
  const [x, y] = [along - a.on[0], up - a.on[1]];
  const [s, t] = [held((x * vy - y * vx) / area, [0, 1]), held((y * ux - x * uy) / area, [0, 1])];
  return add(a.at, add(scale(sub(b.at, a.at), s), scale(sub(d.at, a.at), t)));
}

const keyOf = (code: number, [x, y, z]: Vec3): string => `${code} ${x} ${y} ${z}`;
const cellPlace = (at: Vec3, size: number): Vec3 => at.map((each) => Math.floor(each / size)) as unknown as Vec3;

export function* indexedWallPatiently(meshes: readonly Mesh[]): Patient<IndexedWall> {
  const cells = new Map<string, Cell>();
  for (const mesh of meshes) {
    for (let quad = 0; quad < mesh.length; quad += QUAD) {
      if (quad % (LAID_WALLS.facesAtOnce * QUAD) === 0) yield;
      const code = mesh[quad + WORK_VERTEX_FLOATS - 1]!;
      const kind = KIND_OF.get(code % STONE_ORDER.length);
      if (!kind) continue;
      const size = LAID_WALLS.cell[kind];
      const corners = quadAt(mesh, quad);
      const [[left, right], [low, high]] = [spanned(corners, 0, size), spanned(corners, 1, size)];
      for (let up = low; up <= high; up++) for (let along = left; along <= right; along++) {
        const place = cellPlace(spotNear(corners, (along + 0.5) * size, (up + 0.5) * size), size);
        const key = keyOf(code, place);
        const cell = cells.get(key) ?? { kind, code, place, plots: [] };
        cell.plots.push({ mesh, quad, along, up });
        cells.set(key, cell);
      }
    }
  }
  return { cells };
}

const endKey = (at: Vec3): string => at.map((each) => Math.round(each * 500)).join();
const edgeKey = (from: Vec3, to: Vec3): string => [endKey(from), endKey(to)].toSorted().join();

interface Side {
  readonly quad: number;
  readonly mesh: Mesh;
  readonly corners: readonly WallCorner[];
  readonly normal: Vec3;
  readonly middle: Vec3;
}

interface Sides {
  readonly all: readonly Side[];
  readonly byEdge: ReadonlyMap<string, readonly Side[]>;
}

const sidesNear = ({ cells }: IndexedWall, { code, place }: Cell): Sides => {
  const byEdge = new Map<string, Side[]>();
  const all: Side[] = [];
  const steps = [-1, 0, 1];
  const known = new Map<Mesh, Set<number>>();
  steps.forEach((x) => steps.forEach((y) => steps.forEach((z) => cells.get(keyOf(code, add(place, [x, y, z])))?.plots.forEach(({ mesh, quad }) => {
    const seen = known.get(mesh) ?? new Set();
    if (seen.has(quad)) return;
    known.set(mesh, seen.add(quad));
    const corners = quadAt(mesh, quad);
    const side: Side = { mesh, quad, corners, normal: corners[0]!.normal, middle: middleOf(corners) };
    all.push(side);
    corners.forEach(({ at }, nth) => {
      const key = edgeKey(at, corners[(nth + 1) % corners.length]!.at);
      byEdge.set(key, [...(byEdge.get(key) ?? []), side]);
    });
  }))));
  return { all, byEdge };
};

function covers({ corners, normal }: Side, spot: Vec3): boolean {
  if (Math.abs(dot(normal, sub(spot, corners[0]!.at))) > LAID_WALLS.goesOn.level) return false;
  const turns = corners.map(({ at }, nth) => dot(normal, cross(sub(corners[(nth + 1) % corners.length]!.at, at), sub(spot, at))));
  return turns.every((turn) => turn > -1e-6) || turns.every((turn) => turn < 1e-6);
}

function isBuried({ all }: Sides, corners: readonly WallCorner[]): boolean {
  const [middle, { normal }] = [middleOf(corners), corners[0]!];
  const inner = corners.map(({ at }) => add(middle, scale(sub(at, middle), LAID_WALLS.buried)));
  return all.some((other) => dot(other.normal, normal) < -LAID_STONES.corner && inner.every((spot) => covers(other, spot)));
}

function sideOf({ all, byEdge }: Sides, { mesh, quad }: Plot, corners: readonly WallCorner[], nth: number, near: Vec3): SideKind {
  const [from, to] = [corners[nth]!, corners[(nth + 1) % corners.length]!];
  const beside = (byEdge.get(edgeKey(from.at, to.at)) ?? []).filter((other) => other.mesh !== mesh || other.quad !== quad);
  if (beside.some(({ normal }) => dot(normal, from.normal) > LAID_STONES.corner)) return 'goesOn';
  const along = sub(to.at, from.at);
  const long = dot(along, along);
  if (long === 0) return 'goesOn';
  const spot = add(from.at, scale(along, held(dot(sub(near, from.at), along) / long, [0.02, 0.98])));
  const outward = cross(normalize(along), from.normal);
  const past = add(spot, scale(outward, dot(outward, sub(middleOf(corners), from.at)) > 0 ? -LAID_WALLS.goesOn.past : LAID_WALLS.goesOn.past));
  if (all.some((other) => dot(other.normal, from.normal) > LAID_STONES.corner && covers(other, past))) return 'goesOn';
  return beside.some(({ middle }) => dot(from.normal, sub(middle, from.at)) < -LAID_STONES.least) ? 'breaks' : 'ends';
}

function facesOf(corners: readonly WallCorner[], sides: readonly SideKind[]): readonly WallFace[] {
  const [a, b, c, d] = corners as readonly [WallCorner, WallCorner, WallCorner, WallCorner];
  const even = (pick: (corner: WallCorner) => readonly number[]): number => Math.hypot(...pick(a).map((value, axis) => value + pick(c)[axis]! - pick(b)[axis]! - pick(d)[axis]!));
  if (even(({ at }) => at) < FLAT && even(({ on }) => on) < FLAT) return [{ corners, sides }];
  return [{ corners: [a, b, c], sides: [sides[0]!, sides[1]!, 'goesOn'] }, { corners: [a, c, d], sides: ['goesOn', sides[2]!, sides[3]!] }];
}

const byte = (share: number): number => Math.round(Math.max(-1, Math.min(1, share)) * 127) & 0xff;
const packed = ([x, y, z]: Vec3, last: number): number => (byte(x) | (byte(y) << 8) | (byte(z) << 16) | (byte(last) << 24)) >>> 0;
const half = (metres: number): number => Math.round(Math.max(-1, Math.min(1, metres / LAID_SPAN)) * 32767) & 0xffff;

export interface LaidMesh {
  readonly words: Uint32Array<ArrayBuffer>;
  readonly corners: number;
}

export function laidMesh(wall: IndexedWall, cell: Cell, isRough: boolean): LaidMesh {
  const { kind, code, plots } = cell;
  const size = LAID_WALLS.cell[kind];
  const near = sidesNear(wall, cell);
  const laid: LaidCorner[] = [];
  for (const plot of plots) {
    const corners = quadAt(plot.mesh, plot.quad);
    if (isBuried(near, corners)) continue;
    const [across, over] = [spanned(corners, 0, size), spanned(corners, 1, size)];
    const isMine = ({ along, up }: BondedStone): boolean => held(Math.floor((along[0] + along[1]) / 2 / size), across) === plot.along && held(Math.floor((up[0] + up[1]) / 2 / size), over) === plot.up;
    const sides = corners.map((_, nth) => sideOf(near, plot, corners, nth, spotNear(corners, (plot.along + 0.5) * size, (plot.up + 0.5) * size)));
    facesOf(corners, sides).forEach((face) => layStones(face, STONE_BONDS[kind], shapeOf(kind), isMine, isRough, (piece) => {
      for (let nth = 2; nth < piece.length; nth++) laid.push(piece[0]!, piece[nth - 1]!, piece[nth]!);
    }));
  }
  const floats = new Float32Array(laid.length * WORDS);
  const words = new Uint32Array(floats.buffer);
  laid.forEach(({ at, normal, out, on, sky, over, rough, past }, nth) => {
    const first = nth * WORDS;
    floats.set([...at, ...on], first);
    words.set([packed(normal, sky), packed(out, 0), (half(over) | (half(rough) << 16)) >>> 0, code, packed(past, 0)], first + 5);
  });
  return { words, corners: laid.length };
}

export const laidVertexBuffer: GPUVertexBufferLayout = {
  arrayStride: WORDS * 4,
  attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x2' }, { shaderLocation: 2, offset: 20, format: 'snorm8x4' }, { shaderLocation: 3, offset: 24, format: 'snorm8x4' }, { shaderLocation: 4, offset: 28, format: 'snorm16x2' }, { shaderLocation: 5, offset: 32, format: 'uint32' }, { shaderLocation: 6, offset: 36, format: 'snorm8x4' }],
};

export interface Walled {
  readonly frame: BuiltFrame;
  readonly wall: IndexedWall;
  readonly row: number;
}

interface Near {
  readonly walled: Walled;
  readonly cell: Cell;
  readonly middle: Vec3;
  readonly reach: number;
}

interface Laid extends Near {
  readonly isRough: boolean;
  readonly corners: number;
  readonly vertices: GPUBuffer | null;
}

export interface LaidWalls {
  readonly draw: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'viewProjection' | 'camera'>) => number;
}

const OVERHANGS = 1.5;

export function createLaidWalls(device: GPUDevice, walls: readonly Walled[]): LaidWalls {
  const all = walls.flatMap((walled): readonly Near[] => [...walled.wall.cells.values()].map((cell) => {
    const size = LAID_WALLS.cell[cell.kind];
    const { foot, ahead, up, aside } = walled.frame;
    const [x, y, z] = cell.place.map((each) => (each + 0.5) * size) as unknown as Vec3;
    return { walled, cell, middle: add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z)))), reach: size * 0.87 + OVERHANGS };
  }));
  const laid = new Map<Cell, Laid>();
  let around: Vec3 | undefined;
  let close: readonly Near[] = [];
  const awayFrom = (eye: Vec3, { middle, reach }: Near): number => Math.max(0, distanceBetween(middle, eye) - reach);
  const isRoughAt = ({ cell: { kind } }: Near, away: number): boolean => away < roughSeen(shapeOf(kind)) * LAID_WALLS.ahead;
  const letGo = (cell: Cell): void => {
    laid.get(cell)?.vertices?.destroy();
    laid.delete(cell);
  };
  const lookAround = (eye: Vec3): void => {
    if (around && distanceBetween(around, eye) < LAID_WALLS.looksAgain) return;
    around = eye;
    const reachOf = ({ cell: { kind } }: Near): number => stonesSeen(shapeOf(kind));
    close = all.filter((near) => awayFrom(eye, near) < reachOf(near) * LAID_WALLS.ahead).toSorted((one, other) => awayFrom(eye, one) - awayFrom(eye, other));
    [...laid.values()].filter((near) => awayFrom(eye, near) > reachOf(near) * LAID_WALLS.keeps).forEach(({ cell }) => letGo(cell));
  };
  const layNext = (eye: Vec3): void => {
    const next = close.find((near) => {
      const known = laid.get(near.cell);
      return !known || (!known.isRough && isRoughAt(near, awayFrom(eye, near)));
    });
    if (!next) return;
    const isRough = isRoughAt(next, awayFrom(eye, next));
    const { words, corners } = laidMesh(next.walled.wall, next.cell, isRough);
    letGo(next.cell);
    const vertices = corners === 0 ? null : device.createBuffer({ label: `laid ${next.cell.kind}`, size: words.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    if (vertices) device.queue.writeBuffer(vertices, 0, words);
    laid.set(next.cell, { ...next, isRough, corners, vertices });
  };
  return {
    draw: (pass, view) => {
      lookAround(view.camera);
      layNext(view.camera);
      const sees = seenBy(view);
      let triangles = 0;
      for (const near of laid.values()) {
        const { vertices, corners, middle, reach, cell: { kind }, walled: { row } } = near;
        if (!vertices || awayFrom(view.camera, near) > stonesSeen(shapeOf(kind)) || !sees(middle, reach)) continue;
        pass.setVertexBuffer(0, vertices);
        pass.draw(corners, 1, 0, row);
        triangles += corners / 3;
      }
      return triangles;
    },
  };
}
