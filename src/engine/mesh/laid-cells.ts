/** @central The stones of a wall for whoever stands close to it, as plain numbers, for any thread (mappings/geometry/laid-stones.ts). `indexedWallPatiently` sorts the plain faces a wall is built of into cells once, each cell a few metres of one kind of stone; `laidMesh` lays the stones of one cell. A wall comes as `WallFaces`, its plain mesh and beside it the `stones` that are cut to one face instead of laid in a bond, and `marks`, what a face tells whoever paints its stones, above the CODE_BITS of its kind. The faces are the bed of mortar the stones stand on; a face another block lies flat against gets no stones, since they would look out of the joint. A cell is work for tens of milliseconds, so nobody asks for it between two pictures: gpu/laid-walls.ts asks a thread. */
import { type Patient } from '../math/patience.ts';
import type { FeltMesh } from '../mappings/collision/index.ts';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { type BondedStone, CARVED_CODE, type CarvedLevel, carvedLevelAt, carvedLitUntil, CODE_BITS, LAID_SPAN, LAID_STONES, type LaidCorner, layStones, type SideKind, STONE_BONDS, STONE_LEVELS, STONE_SHAPES, type StoneLevel, stoneLevelAt, stonesSeen, type WallCorner, type WallFace } from '../mappings/geometry/index.ts';
import { STONE_ORDER } from './bridges/index.ts';
import { CARVINGS, type PlacedCarving, turnedWith } from './carvings.ts';
import { packedPaint } from './packed-paint.ts';
import { WORK_VERTEX_FLOATS } from './work-shapes.ts';

export const LAID_CELLS = { size: { ashlar: 4, bossed: 4, paving: 3, carved: 1 }, facesAtOnce: 1000, goesOn: { past: 0.02, level: 0.01 }, buried: 0.98 } as const;

export type BondedKind = keyof typeof STONE_BONDS;
export type LaidKind = BondedKind | 'carved';
export type LaidLevel = StoneLevel | CarvedLevel;
export const LAID_LEVELS: readonly LaidLevel[] = [...STONE_LEVELS, 'proud', 'fine'];
export type WallMesh = Float32Array<ArrayBuffer>;

export interface WallFaces {
  readonly mesh: WallMesh;
  readonly stones?: ReadonlyMap<number, BondedStone>;
  readonly marks?: ReadonlyMap<number, number>;
  readonly carvings?: readonly PlacedCarving[];
}

const KINDS = Object.keys(STONE_BONDS) as readonly BondedKind[];
const KIND_OF = new Map(KINDS.map((kind) => [STONE_ORDER.indexOf(kind), kind]));
export const laidSeen = (kind: LaidKind): number => (kind === 'carved' ? carvedLitUntil('proud') : stonesSeen(STONE_SHAPES[kind]));
export const laidLevelAt = (kind: LaidKind, away: number): LaidLevel => (kind === 'carved' ? carvedLevelAt(away) : stoneLevelAt(STONE_SHAPES[kind], away));
export const WALL_QUAD = 6 * WORK_VERTEX_FLOATS;
const CORNERS = [0, 1, 2, 5] as const;
const FLAT = 0.003;
export const LAID_WORDS = 10;

interface Plot {
  readonly faces: WallFaces;
  readonly quad: number;
  readonly along: number;
  readonly up: number;
}

export interface Cell {
  readonly kind: LaidKind;
  readonly code: number;
  readonly place: Vec3;
  readonly plots: Plot[];
  readonly carving?: PlacedCarving;
}

export interface IndexedWall {
  readonly cells: ReadonlyMap<string, Cell>;
}

export type LaidCell = Pick<Cell, 'kind' | 'place'> & { readonly key: string };

export interface WallBeside {
  readonly cells: readonly LaidCell[];
  readonly lay: (key: string, level: LaidLevel) => Promise<LaidMesh>;
  readonly feel: (key: string) => Promise<FeltMesh>;
}

export type IndexWall = (faces: readonly WallFaces[], work: object) => Promise<WallBeside>;

const cornerOf = (mesh: WallMesh, quad: number, nth: number): WallCorner => {
  const at = quad + CORNERS[nth]! * WORK_VERTEX_FLOATS;
  return { at: [mesh[at]!, mesh[at + 1]!, mesh[at + 2]!], normal: [mesh[at + 3]!, mesh[at + 4]!, mesh[at + 5]!], on: [mesh[at + 6]!, mesh[at + 7]!], sky: mesh[at + 8]! };
};
const quadAt = (mesh: WallMesh, quad: number): readonly WallCorner[] => CORNERS.map((_, nth) => cornerOf(mesh, quad, nth));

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

export function* indexedWallPatiently(walls: readonly WallFaces[]): Patient<IndexedWall> {
  const cells = new Map<string, Cell>();
  for (const faces of walls) {
    const { mesh, carvings = [] } = faces;
    for (const carving of carvings) {
      const place = cellPlace(carving.at, LAID_CELLS.size.carved);
      cells.set(keyOf(CARVED_CODE, place), { kind: 'carved', code: CARVED_CODE, place, plots: [], carving });
    }
    for (let quad = 0; quad < mesh.length; quad += WALL_QUAD) {
      if (quad % (LAID_CELLS.facesAtOnce * WALL_QUAD) === 0) yield;
      const code = mesh[quad + WORK_VERTEX_FLOATS - 1]!;
      const kind = KIND_OF.get(code % STONE_ORDER.length);
      if (!kind) continue;
      const size = LAID_CELLS.size[kind];
      const corners = quadAt(mesh, quad);
      const [[left, right], [low, high]] = [spanned(corners, 0, size), spanned(corners, 1, size)];
      for (let up = low; up <= high; up++) for (let along = left; along <= right; along++) {
        const place = cellPlace(spotNear(corners, (along + 0.5) * size, (up + 0.5) * size), size);
        const key = keyOf(code, place);
        const cell = cells.get(key) ?? { kind, code, place, plots: [] };
        cell.plots.push({ faces, quad, along, up });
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
  readonly mesh: WallMesh;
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
  const known = new Map<WallMesh, Set<number>>();
  steps.forEach((x) => steps.forEach((y) => steps.forEach((z) => cells.get(keyOf(code, add(place, [x, y, z])))?.plots.forEach(({ faces: { mesh }, quad }) => {
    const seen = known.get(mesh) ?? new Set();
    if (seen.has(quad)) return;
    known.set(mesh, seen.add(quad));
    const corners = quadAt(mesh, quad);
    const side: Side = { mesh, quad, corners, normal: corners[0]!.normal, middle: middleOf(corners) };
    all.push(side);
    corners.forEach(({ at }, nth) => {
      const key = edgeKey(at, corners[(nth + 1) % corners.length]!.at);
      const sharing = byEdge.get(key);
      if (sharing) sharing.push(side);
      else byEdge.set(key, [side]);
    });
  }))));
  return { all, byEdge };
};

function covers({ corners, normal }: Side, spot: Vec3): boolean {
  if (Math.abs(dot(normal, sub(spot, corners[0]!.at))) > LAID_CELLS.goesOn.level) return false;
  const turns = corners.map(({ at }, nth) => dot(normal, cross(sub(corners[(nth + 1) % corners.length]!.at, at), sub(spot, at))));
  return turns.every((turn) => turn > -1e-6) || turns.every((turn) => turn < 1e-6);
}

function isBuried({ all }: Sides, corners: readonly WallCorner[]): boolean {
  const [middle, { normal }] = [middleOf(corners), corners[0]!];
  const inner = corners.map(({ at }) => add(middle, scale(sub(at, middle), LAID_CELLS.buried)));
  return all.some((other) => dot(other.normal, normal) < -LAID_STONES.corner && inner.every((spot) => covers(other, spot)));
}

function sideOf({ all, byEdge }: Sides, { faces: { mesh }, quad }: Plot, corners: readonly WallCorner[], nth: number, near: Vec3): SideKind {
  const [from, to] = [corners[nth]!, corners[(nth + 1) % corners.length]!];
  const beside = (byEdge.get(edgeKey(from.at, to.at)) ?? []).filter((other) => other.mesh !== mesh || other.quad !== quad);
  if (beside.some(({ normal }) => dot(normal, from.normal) > LAID_STONES.corner)) return 'goesOn';
  const along = sub(to.at, from.at);
  const long = dot(along, along);
  if (long === 0) return 'goesOn';
  const spot = add(from.at, scale(along, held(dot(sub(near, from.at), along) / long, [0.02, 0.98])));
  const outward = cross(normalize(along), from.normal);
  const past = add(spot, scale(outward, dot(outward, sub(middleOf(corners), from.at)) > 0 ? -LAID_CELLS.goesOn.past : LAID_CELLS.goesOn.past));
  if (all.some((other) => dot(other.normal, from.normal) > LAID_STONES.corner && covers(other, past))) return 'goesOn';
  return beside.some(({ middle }) => dot(from.normal, sub(middle, from.at)) < -LAID_STONES.least) ? 'breaks' : 'ends';
}

function facesOf(corners: readonly WallCorner[], sides: readonly SideKind[], stone?: BondedStone): readonly WallFace[] {
  const [a, b, c, d] = corners as readonly [WallCorner, WallCorner, WallCorner, WallCorner];
  const even = (pick: (corner: WallCorner) => readonly number[]): number => Math.hypot(...pick(a).map((value, axis) => value + pick(c)[axis]! - pick(b)[axis]! - pick(d)[axis]!));
  if (even(({ at }) => at) < FLAT && even(({ on }) => on) < FLAT) return [{ corners, sides, stone }];
  return [{ corners: [a, b, c], sides: [sides[0]!, sides[1]!, 'goesOn'], stone }, { corners: [a, c, d], sides: ['goesOn', sides[2]!, sides[3]!], stone }];
}

const byte = (share: number): number => Math.round(Math.max(-1, Math.min(1, share)) * 127) & 0xff;
const packed = ([x, y, z]: Vec3, last: number): number => (byte(x) | (byte(y) << 8) | (byte(z) << 16) | (byte(last) << 24)) >>> 0;
const half = (metres: number): number => Math.round(Math.max(-1, Math.min(1, metres / LAID_SPAN)) * 32767) & 0xffff;

export interface LaidMesh {
  readonly words: Uint32Array<ArrayBuffer>;
  readonly corners: number;
}

const FIRST_CORNERS = 4096;

function createCornerStore(): { readonly keep: (corner: LaidCorner, made: number) => void; readonly finished: () => LaidMesh } {
  let floats = new Float32Array(FIRST_CORNERS * LAID_WORDS);
  let words = new Uint32Array(floats.buffer);
  let corners = 0;
  const makeRoom = (): void => {
    if ((corners + 1) * LAID_WORDS <= floats.length) return;
    const larger = new Float32Array(floats.length * 2);
    larger.set(floats);
    floats = larger;
    words = new Uint32Array(larger.buffer);
  };
  return {
    keep: ({ at, normal, out, on, sky, over, rough, past, own }, made) => {
      makeRoom();
      const first = corners * LAID_WORDS;
      floats.set(at, first);
      floats.set(on, first + 3);
      words[first + 5] = packed(normal, sky);
      words[first + 6] = packed(out, own);
      words[first + 7] = (half(over) | (half(rough) << 16)) >>> 0;
      words[first + 8] = made;
      words[first + 9] = packed(past, 0);
      corners += 1;
    },
    finished: () => ({ words: words.slice(0, corners * LAID_WORDS), corners }),
  };
}

function carvedMesh(placed: PlacedCarving, level: CarvedLevel): LaidMesh {
  const laid = createCornerStore();
  const { figure, at, paint } = placed;
  const made = CARVED_CODE + packedPaint(paint) * 2 ** CODE_BITS;
  const turned = (way: Vec3): Vec3 => turnedWith(placed, way);
  for (const corner of CARVINGS[figure]().corners(level)) {
    laid.keep({ at: add(at, turned(corner.at)), normal: turned(corner.normal), out: turned(corner.rests), on: [corner.open, 0], sky: 1, over: corner.over, rough: corner.fine, past: turned(corner.proud), own: 0 }, made);
  }
  return laid.finished();
}

export interface LaidFace {
  readonly face: WallFace;
  readonly isMine: (stone: BondedStone) => boolean;
  readonly mark: number;
}

export function* laidFaces(wall: IndexedWall, cell: Cell): Generator<LaidFace> {
  const { kind, plots } = cell;
  const size = LAID_CELLS.size[kind];
  const near = sidesNear(wall, cell);
  for (const plot of plots) {
    const corners = quadAt(plot.faces.mesh, plot.quad);
    if (isBuried(near, corners)) continue;
    const [across, over] = [spanned(corners, 0, size), spanned(corners, 1, size)];
    const isMine = ({ along, up }: BondedStone): boolean => held(Math.floor((along[0] + along[1]) / 2 / size), across) === plot.along && held(Math.floor((up[0] + up[1]) / 2 / size), over) === plot.up;
    const sides = corners.map((_, nth) => sideOf(near, plot, corners, nth, spotNear(corners, (plot.along + 0.5) * size, (plot.up + 0.5) * size)));
    for (const face of facesOf(corners, sides, plot.faces.stones?.get(plot.quad))) yield { face, isMine, mark: plot.faces.marks?.get(plot.quad) ?? 0 };
  }
}

export function laidMesh(wall: IndexedWall, cell: Cell, seen: LaidLevel): LaidMesh {
  const { kind, code, carving } = cell;
  if (kind === 'carved') return carvedMesh(carving!, seen as CarvedLevel);
  const level = seen as StoneLevel;
  const laid = createCornerStore();
  for (const { face, isMine, mark } of laidFaces(wall, cell)) {
    layStones(face, STONE_BONDS[kind], STONE_SHAPES[kind], isMine, level, (piece) => {
      for (let nth = 2; nth < piece.length; nth++) [0, nth - 1, nth].forEach((corner) => laid.keep(piece[corner]!, code + mark * 2 ** CODE_BITS));
    });
  }
  return laid.finished();
}
