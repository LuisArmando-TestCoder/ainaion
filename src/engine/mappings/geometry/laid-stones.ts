/** @central The stones of a wall as shapes, for an eye within reach of them. Whoever builds only lays plain faces; a face knows where it lies on its bond (`on`, in metres), and `layStones` covers it with the very stones its picture shows. The face is the bed of mortar and a stone is a stack of low forms on it: flanks that come out of the joint, a broken arris `deep` over the bed, a top that tips by its own chance, and for a `boss` the rough belly a mason left standing inside a drafted margin. From where the joint is lost in a pixel only the belly is left of such a stone (`STONE_LEVELS`). All of them are flat pieces with heights, first made for the whole stone and then cut off where the face ends. A face that is part of one `stone`, a flag cut to its place, brings that stone with it instead of a bond. What the face does at its ends its `sides` tell: where the wall `goesOn` the stone goes on over the next face without a seam, where it `breaks` round a corner of the building two faces share one edge as far out as their stones stand, sharp, since a bevel there would catch the sun and draw a bright line round a wall in the shade, and where it just ends the stone shows its flank. Every corner says how far it stands over the bed and how much of that is rough, and by what share it lies `past` the corner of the building, so that it sinks back by the rule of stands-out.ts, out of both walls of a corner at once. */
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { gradientNoise3 } from '../../math/noise.ts';
import { type Bond, type BondedStone, bondedStones, type Span, STONE_BONDS } from './bonds.ts';
import { goneFrom } from './corner-settles.wgsl.ts';

export interface StoneBoss {
  readonly margin: number;
  readonly slope: number;
  readonly stands: number;
  readonly rough: number;
  readonly every: number;
}

export interface StoneShape {
  readonly joint: number;
  readonly deep: number;
  readonly arris: number;
  readonly tips: number;
  readonly boss?: StoneBoss;
}

export const STONE_SHAPES = {
  ashlar: { joint: 0.005, deep: 0.02, arris: 0.009, tips: 0.005 },
  bossed: { joint: 0.006, deep: 0.028, arris: 0.012, tips: 0.004, boss: { margin: 0.06, slope: 0.05, stands: 0.085, rough: 0.045, every: 0.24 } },
  paving: { joint: 0.005, deep: 0.012, arris: 0.009, tips: 0.003 },
} as const satisfies Readonly<Record<keyof typeof STONE_BONDS, StoneShape>>;

export const LAID_STONES = { corner: 0.9, level: 0.002, laps: 0.0015, rough: { metres: 0.31, by: 1.6, rim: 0.6, swells: 0.5, salt: 1871 }, least: 1e-4, facesOut: 0.2 } as const;

export const LAID_SPAN = 0.25;

export interface WallCorner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly on: readonly [number, number];
  readonly sky: number;
}

export type SideKind = 'goesOn' | 'breaks' | 'ends';

export interface WallFace {
  readonly stone?: BondedStone | undefined;
  readonly corners: readonly WallCorner[];
  readonly sides: readonly SideKind[];
}

export interface LaidCorner extends WallCorner {
  readonly out: Vec3;
  readonly over: number;
  readonly rough: number;
  readonly past: Vec3;
  readonly own: number;
}

export const CODE_BITS = 8;
export const CARVED_CODE = 2 ** CODE_BITS - 1;
const SIZES = { steps: 1000, bits: 12 } as const;

export const singleStone = (long: number, deep: number, own: number): BondedStone => ({ along: [0, long], up: [0, deep], own: [own, own, 1 - own, own] });
export const sizeBits = ({ along, up }: BondedStone): number => Math.round(along[1] * SIZES.steps) + Math.round(up[1] * SIZES.steps) * 2 ** SIZES.bits;
export const STONE_SIZE_WGSL = `
fn stoneSize(bits: u32) -> vec2f {
  return vec2f(vec2u(bits & ${2 ** SIZES.bits - 1}u, bits >> ${SIZES.bits}u)) / ${SIZES.steps}.0;
}
`;

type LayPiece = (corners: readonly LaidCorner[]) => void;
type Spot = readonly [along: number, up: number, over: number, rough: number];
type Line = (spot: Spot) => number;

export const standsOf = ({ deep, boss }: StoneShape): number => deep + (boss?.stands ?? 0);
export const stonesSeen = (shape: StoneShape): number => goneFrom(standsOf(shape));
export const STONE_LEVELS = ['swells', 'cut', 'rough'] as const;
export type StoneLevel = (typeof STONE_LEVELS)[number];

export const stoneLevelAt = (shape: StoneShape, away: number): StoneLevel => {
  if (!shape.boss) return 'cut';
  if (away < goneFrom(shape.boss.rough)) return 'rough';
  return away < goneFrom(shape.deep) ? 'cut' : 'swells';
};

function keptBy(piece: readonly Spot[], line: Line): readonly Spot[] {
  return piece.flatMap((spot, nth) => {
    const before = piece[(nth + piece.length - 1) % piece.length]!;
    const [was, is] = [line(before), line(spot)];
    const crossing = (): Spot => before.map((value, axis) => value + ((spot[axis]! - value) * was) / (was - is)) as unknown as Spot;
    if (is >= 0) return was >= 0 ? [spot] : [crossing(), spot];
    return was >= 0 ? [crossing()] : [];
  });
}

const spread = ([low, high]: Span, count: number): readonly number[] => Array.from({ length: count + 1 }, (_, nth) => low + ((high - low) * nth) / count);

const ringed = (foot: readonly Spot[], top: readonly Spot[]): readonly (readonly Spot[])[] => foot.map((spot, nth) => {
  const after = (nth + 1) % foot.length;
  return [spot, foot[after]!, top[after]!, top[nth]!];
});

function piecesOf({ along, up, own }: BondedStone, { joint, deep, arris, tips, boss }: StoneShape, level: StoneLevel): readonly (readonly Spot[])[] {
  const isRough = level === 'rough';
  const middle = [(along[0] + along[1]) / 2, (up[0] + up[1]) / 2] as const;
  const half = [(along[1] - along[0]) / 2 - joint, (up[1] - up[0]) / 2 - joint] as const;
  if (Math.min(...half) <= arris) return [];
  const tipped = (x: number, y: number): number => -tips * (0.5 + 0.25 * ((x * (own[1] * 2 - 1)) / half[0] + (y * (own[2] * 2 - 1)) / half[1]));
  const ring = (inset: number, over: number, tips_: number): readonly Spot[] => {
    const [wide, tall] = [half[0] - inset, half[1] - inset];
    return [[-wide, -tall], [wide, -tall], [wide, tall], [-wide, tall]].map(([x, y]): Spot => [middle[0] + x!, middle[1] + y!, deep + over + tips_ * tipped(x!, y!), 0]);
  };
  const [foot, rim, top] = [ring(0, -deep, 0), ring(0, -arris, 1), ring(arris, 0, 1)];
  const edges = [...ringed(foot, rim), ...ringed(rim, top)];
  if (!boss || Math.min(...half) <= boss.margin + boss.slope * 1.5) return [...edges, top];
  const draft = ring(boss.margin, 0, 1);
  const [wide, tall] = [half[0] - boss.margin - boss.slope, half[1] - boss.margin - boss.slope];
  const columns = isRough ? Math.max(2, Math.round((2 * wide) / boss.every)) : 1;
  const rows = isRough ? Math.max(2, Math.round((2 * tall) / boss.every)) : 1;
  const [xs, ys] = [spread([middle[0] - wide, middle[0] + wide], columns), spread([middle[1] - tall, middle[1] + tall], rows)];
  const belly = (column: number, row: number): Spot => {
    const [x, y] = [xs[column]!, ys[row]!];
    const isRim = column === 0 || row === 0 || column === columns || row === rows;
    const noise = gradientNoise3(x / LAID_STONES.rough.metres + own[0] * 19, y / LAID_STONES.rough.metres, own[3] * 7, LAID_STONES.rough.salt);
    const rough = isRough ? boss.rough * (Math.max(-1, Math.min(1, noise * LAID_STONES.rough.by)) * (isRim ? LAID_STONES.rough.rim : 1) + (isRim ? 0 : LAID_STONES.rough.swells)) : 0;
    return [x, y, deep + boss.stands + rough, rough];
  };
  const cells = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (__, column) => [belly(column, row), belly(column + 1, row), belly(column + 1, row + 1), belly(column, row + 1)] as const)).flat();
  const around: readonly Spot[] = [...xs.map((_, nth) => belly(nth, 0)), ...ys.slice(1).map((_, nth) => belly(columns, nth + 1)), ...xs.slice(1).map((_, nth) => belly(columns - 1 - nth, rows)), ...ys.slice(2).map((_, nth) => belly(0, rows - 1 - nth))];
  const drafted = around.map(([x, y]): Spot => {
    const share = [(x - middle[0]) / wide, (y - middle[1]) / tall] as const;
    const [dx, dy] = [share[0] * (half[0] - boss.margin), share[1] * (half[1] - boss.margin)];
    return [middle[0] + dx, middle[1] + dy, deep + tipped(dx, dy), 0];
  });
  if (level === 'swells') return [...ringed(ring(boss.margin, -deep, 0), around), around];
  return [...edges, ...ringed(top, draft), ...ringed(drafted, around), ...cells.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]])];
}

interface Side {
  readonly line: Line;
  readonly kind: SideKind;
  readonly beyond: Vec3;
}

interface Frame {
  readonly out: Vec3;
  readonly cornerAt: (spot: Spot) => WallCorner;
  readonly sides: readonly Side[];
  readonly field: { readonly along: Span; readonly up: Span };
}

const pastOf = (spot: Spot, sides: readonly Side[], deep: number): Vec3 => sides.filter(({ kind }) => kind === 'breaks').reduce<Vec3>((sum, { line, beyond }) => add(sum, scale(beyond, Math.min(1, Math.max(0, -line(spot) / deep)))), [0, 0, 0]);
const spanOf = (values: readonly number[]): Span => [Math.min(...values), Math.max(...values)];

function frameOf({ corners, sides: kinds }: WallFace): Frame | null {
  const [a, b, c] = corners as readonly [WallCorner, WallCorner, WallCorner];
  const [ux, uy, vx, vy] = [b.on[0] - a.on[0], b.on[1] - a.on[1], c.on[0] - a.on[0], c.on[1] - a.on[1]];
  const area = ux * vy - uy * vx;
  if (Math.abs(area) < LAID_STONES.least) return null;
  const turns = Math.sign(area);
  const straight = normalize(cross(sub(b.at, a.at), sub(c.at, a.at)));
  const share = ([x, y]: Spot): readonly [number, number] => [((x - a.on[0]) * vy - (y - a.on[1]) * vx) / area, ((y - a.on[1]) * ux - (x - a.on[0]) * uy) / area];
  const middle = scale(corners.reduce<Vec3>((sum, { at }) => add(sum, at), [0, 0, 0]), 1 / corners.length);
  const sides = corners.map(({ at, on: [x0, y0] }, nth) => {
    const { at: next, on: [x1, y1] } = corners[(nth + 1) % corners.length]!;
    const across = cross(straight, sub(next, at));
    const long = Math.hypot(x1 - x0, y1 - y0);
    return { line: ([x, y]: Spot) => (long === 0 ? 1 : (turns * ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0))) / long), kind: kinds[nth]!, beyond: long === 0 ? across : scale(normalize(across), dot(across, sub(at, middle)) < 0 ? -1 : 1) };
  });
  return {
    out: dot(straight, a.normal) < 0 ? scale(straight, -1) : straight,
    cornerAt: (spot) => {
      const [s, t] = share(spot);
      const mixed = (pick: (corner: WallCorner) => Vec3): Vec3 => add(pick(a), add(scale(sub(pick(b), pick(a)), s), scale(sub(pick(c), pick(a)), t)));
      return { at: mixed(({ at }) => at), normal: normalize(mixed(({ normal }) => normal)), on: [spot[0], spot[1]], sky: a.sky + (b.sky - a.sky) * s + (c.sky - a.sky) * t };
    },
    sides,
    field: { along: spanOf(corners.map(({ on }) => on[0])), up: spanOf(corners.map(({ on }) => on[1])) },
  };
}

export interface FaceSpot {
  readonly on: readonly [number, number];
  readonly over: number;
  readonly out: Vec3;
}

export type SpotOn = (at: Vec3) => FaceSpot;

export function spotsOn({ corners: [a, b, c] }: WallFace): SpotOn | null {
  const [one, other] = [sub(b!.at, a!.at), sub(c!.at, a!.at)];
  const across = cross(one, other);
  const size = dot(across, across);
  if (size < LAID_STONES.least ** 2) return null;
  const out = scale(across, Math.sign(dot(across, a!.normal)) / Math.sqrt(size));
  const [alongOne, alongOther] = [scale(cross(other, across), 1 / size), scale(cross(across, one), 1 / size)];
  const wayOf = (axis: 0 | 1): Vec3 => add(scale(alongOne, b!.on[axis] - a!.on[axis]), scale(alongOther, c!.on[axis] - a!.on[axis]));
  const [along, up] = [wayOf(0), wayOf(1)];
  const startsAt = (way: Vec3, from: number): number => from - dot(way, a!.at);
  const [fromAlong, fromUp, level] = [startsAt(along, a!.on[0]), startsAt(up, a!.on[1]), dot(out, a!.at)];
  return (at) => ({ on: [fromAlong + dot(along, at), fromUp + dot(up, at)], over: dot(out, at) - level, out });
}

function loweredAt({ deep, boss }: StoneShape): readonly (readonly [until: number, most: number])[] {
  const fromCorner: readonly (readonly [number, number])[] = boss ? [[0, deep], [boss.margin, deep], [boss.margin + boss.slope, deep + boss.stands]] : [[0, deep]];
  return fromCorner.map(([until, most]) => [until - deep, most]);
}

function brokenAt(pieces: readonly (readonly Spot[])[], line: Line, shape: StoneShape): readonly (readonly Spot[])[] {
  const steps = loweredAt(shape);
  const held = (piece: readonly Spot[], most: (away: number) => number): readonly Spot[] => piece.map((spot) => {
    const over = Math.min(spot[2], most(line(spot)));
    return [spot[0], spot[1], over, over < spot[2] ? 0 : spot[3]];
  });
  return pieces.flatMap((piece) => [
    ...steps.slice(1).map(([until, high], nth) => {
      const [from, low] = steps[nth]!;
      return held(keptBy(keptBy(piece, (spot) => line(spot) - from), (spot) => until - line(spot)), (away) => low + ((high - low) * (away - from)) / (until - from));
    }),
    held(keptBy(piece, (spot) => line(spot) - steps.at(-1)![0]), () => steps.at(-1)![1] + (shape.boss ? shape.boss.stands : 0)),
  ].filter(({ length }) => length > 2));
}

const areaOf = (points: readonly Vec3[]): Vec3 => points.slice(2).reduce<Vec3>((sum, point, nth) => add(sum, cross(sub(points[nth + 1]!, points[0]!), sub(point, points[0]!))), [0, 0, 0]);

function hemsOf(pieces: readonly (readonly Spot[])[], line: Line): readonly (readonly Spot[])[] {
  const isLast = (spot: Spot): boolean => Math.abs(line(spot) + LAID_STONES.laps) < LAID_STONES.least;
  const onBed = ([x, y]: Spot): Spot => [x, y, 0, 0];
  return pieces.flatMap((piece) => piece.flatMap((spot, nth) => {
    const after = piece[(nth + 1) % piece.length]!;
    return isLast(spot) && isLast(after) ? [[onBed(spot), onBed(after), after, spot]] : [];
  }));
}

function cutAt(pieces: readonly (readonly Spot[])[], { line, kind }: Side, shape: StoneShape): readonly (readonly Spot[])[] {
  if (kind === 'breaks') return brokenAt(pieces, line, shape);
  const kept = pieces.map((piece) => keptBy(piece, (spot) => line(spot) + LAID_STONES.laps)).filter(({ length }) => length > 2);
  return kind === 'ends' ? [...kept, ...hemsOf(kept, line)] : kept;
}

export function layStones(face: WallFace, bond: Bond, shape: StoneShape, isMine: (stone: BondedStone) => boolean, seen: StoneLevel, lay: LayPiece): void {
  const frame = frameOf(face);
  if (!frame) return;
  const { out, cornerAt, sides, field } = frame;
  const nearSide = shape.boss ? shape.boss.margin + shape.boss.slope : shape.arris;
  for (const stone of face.stone ? [face.stone] : bondedStones(bond, field)) {
    if (!isMine(stone)) continue;
    const cut = sides.filter(({ line }) => Math.min(...stone.along.flatMap((x) => stone.up.map((y) => line([x, y, 0, 0])))) < nearSide);
    const level = cut.some(({ kind }) => kind === 'breaks') ? { ...shape, tips: 0 } : shape;
    const pieces = cut.reduce((kept, side) => cutAt(kept, side, shape), piecesOf(stone, level, seen));
    const heart = cornerAt([(stone.along[0] + stone.along[1]) / 2, (stone.up[0] + stone.up[1]) / 2, 0, 0]).at;
    for (const piece of pieces) {
      const corners = piece.map(cornerAt);
      const points = corners.map(({ at, normal }, nth) => add(at, scale(normal, piece[nth]![2])));
      const area = areaOf(points);
      const size = Math.hypot(...area);
      if (size < LAID_STONES.least * LAID_STONES.least) continue;
      const middle = scale(points.reduce(add), 1 / points.length);
      const turns = dot(area, add(scale(out, LAID_STONES.facesOut), sub(middle, heart))) < 0 ? -1 : 1;
      const facing = scale(area, turns / size);
      const laid = corners.map((corner, nth): LaidCorner => ({ ...corner, at: points[nth]!, normal: normalize(add(facing, sub(corner.normal, out))), out: corner.normal, over: Math.max(0, piece[nth]![2] - LAID_STONES.level), rough: piece[nth]![3], past: pastOf(piece[nth]!, cut, shape.deep), own: stone.own[0] }));
      lay(turns < 0 ? laid.toReversed() : laid);
    }
  }
}
