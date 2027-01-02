/** @central Draws the pieces of an airship's plan: every form of `Piece` has its one way of becoming triangles here, from the same lengths the feet are stopped by. `meshOf` sorts what it draws by how far off it is worth seeing and by whether light goes through it. Flowers and folds follow the golden angle, so no two lie alike and every visit finds the same ones. */
import { add, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { type AirshipSeen, type AngelPiece, type ArchPiece, type BlossomPiece, type DomePiece, type FlightPiece, type GarlandPiece, type HoopPiece, isVeiled, movedBy, type Piece, type SheetPiece, type ShaftPiece, type TurnedPiece, type VaultPiece, type WedgePiece } from '../../world/airship/index.ts';
import { type PartLevel, partLevels, type Ring, roundness, simplified } from '../../world/parts/index.ts';
import { block, type Brush, flat, grid, rod, runBody, smoothGrid, turnedBody } from './airship-shapes.ts';

export const PIECE_MESH = { arch: 20, vault: [16, 14], dome: [48, 12], hoop: 96, step: 0.25, petals: 5, golden: 2.39996, rod: 8, skirt: { drops: 12, opens: 11, bends: 0.6 }, feathers: 11 } as const;

const TURN = 2 * Math.PI;
const M = PIECE_MESH;
const SIDES = [-1, 1] as const;
const share = (index: number, salt: number): number => {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

function drawArch(brush: Brush, rim: Brush, { at: [x, y, z], runs, opens, spring, crown, wide, tall, thick }: ArchPiece): void {
  const spot = (along: number, height: number, across: number): Vec3 => (runs === 'ahead' ? [x + along, y + height, z + across] : [x + across, y + height, z + along]);
  const way = (along: number, height: number, across: number): Vec3 => (runs === 'ahead' ? [along, height, across] : [across, height, along]);
  const line = Array.from({ length: M.arch + 1 }, (_, index): readonly [number, number] => {
    const angle = Math.PI * (1 - index / M.arch);
    return [Math.cos(angle) * opens, spring + Math.sin(angle) * crown];
  });
  for (const side of SIDES) {
    for (let index = 0; index < M.arch; index++) {
      const [[a, low], [b, high]] = [line[index]!, line[index + 1]!];
      flat(brush, [spot(a, low, side * thick), spot(b, high, side * thick), spot(b, tall, side * thick), spot(a, tall, side * thick)], way(0, 0, side));
      const [out, over] = [1.045, 0.5];
      flat(rim, [spot(a, low, side * (thick + 0.22)), spot(b, high, side * (thick + 0.22)), spot(b * out, high + over, side * (thick + 0.22)), spot(a * out, low + over, side * (thick + 0.22))], way(0, 0, side));
    }
    if (wide - opens > 0.05) for (const end of SIDES) flat(brush, [spot(end * opens, 0, side * thick), spot(end * wide, 0, side * thick), spot(end * wide, tall, side * thick), spot(end * opens, tall, side * thick)], way(0, 0, side));
  }
  for (let index = 0; index < M.arch; index++) {
    const [[a, low], [b, high]] = [line[index]!, line[index + 1]!];
    flat(rim, [spot(a, low, -thick), spot(b, high, -thick), spot(b, high, thick), spot(a, low, thick)], way(-(a + b), spring - (low + high) / 2 - 0.01, 0));
  }
  for (const end of SIDES) {
    flat(brush, [spot(end * opens, 0, -thick), spot(end * opens, 0, thick), spot(end * opens, spring, thick), spot(end * opens, spring, -thick)], way(-end, 0, 0));
    flat(brush, [spot(end * wide, 0, -thick), spot(end * wide, 0, thick), spot(end * wide, tall, thick), spot(end * wide, tall, -thick)], way(end, 0, 0));
  }
}

function drawFlight(brush: Brush, carpet: Brush, { at: [x, y, z], half, rise, steep }: FlightPiece): void {
  const steps = Math.round(rise / M.step);
  const deep = rise / steep / steps;
  const tread = (which: Brush, index: number, wide: number, over: number): void => {
    const [a, b] = [x + index * deep, x + (index + 1) * deep];
    const [low, top] = [y + index * M.step + over, y + (index + 1) * M.step + over];
    flat(which, [[a - over, top, z - wide], [b, top, z - wide], [b, top, z + wide], [a - over, top, z + wide]], [0, 1, 0]);
    flat(which, [[a - over, low, z - wide], [a - over, low, z + wide], [a - over, top, z + wide], [a - over, top, z - wide]], [-1, 0, 0]);
  };
  for (let index = 0; index < steps; index++) {
    tread(brush, index, half, 0);
    tread(carpet, index, half * 0.42, 0.03);
  }
  const long = rise / steep;
  const pieces = Math.ceil(long / 12);
  for (let index = 0; index < pieces; index++) {
    const [a, b] = [index / pieces, (index + 1) / pieces];
    const at = (part: number, over: number, side: number): Vec3 => [x + part * long, y + part * rise + over, z + side];
    flat(brush, [at(a, -3, -half), at(b, -3, -half), at(b, -3, half), at(a, -3, half)], [0, -1, 0]);
    for (const side of SIDES) {
      const [inner, outer] = [side * half, side * (half + 0.8)];
      flat(brush, [at(a, -3, outer), at(b, -3, outer), at(b, 1.3, outer), at(a, 1.3, outer)], [0, 0, side]);
      flat(brush, [at(a, 0, inner), at(b, 0, inner), at(b, 1.3, inner), at(a, 1.3, inner)], [0, 0, -side]);
      flat(brush, [at(a, 1.3, inner), at(b, 1.3, inner), at(b, 1.3, outer), at(a, 1.3, outer)], [0, 1, 0]);
    }
  }
}

function drawWedge(brush: Brush, { at: [x, y, z], long, wide: [near, far], falls, thick }: WedgePiece): void {
  const pieces = 10;
  const at = (part: number, over: number, side: number): Vec3 => [x - part * long, y - part * long * falls + over, z + side * (near + (far - near) * part)];
  for (let index = 0; index < pieces; index++) {
    const [a, b] = [index / pieces, (index + 1) / pieces];
    flat(brush, [at(a, 0, -1), at(b, 0, -1), at(b, 0, 1), at(a, 0, 1)], [0, 1, 0]);
    flat(brush, [at(a, -thick, -1), at(b, -thick, -1), at(b, -thick, 1), at(a, -thick, 1)], [0, -1, 0]);
    for (const side of SIDES) flat(brush, [at(a, -thick, side), at(b, -thick, side), at(b, 0, side), at(a, 0, side)], [0, 0, side]);
  }
  flat(brush, [at(1, -thick, -1), at(1, -thick, 1), at(1, 0, 1), at(1, 0, -1)], [-1, 0, 0]);
}

function drawVault(brush: Brush, { at: [x, y, z], half: [ahead, aside], rise, isCrossed, finish }: VaultPiece): void {
  const bow = (part: number): number => Math.sqrt(Math.max(0, 1 - part * part));
  const isCushion = finish === 'linen';
  const over = (u: number, v: number): number => {
    if (isCushion) return rise * (bow(u) * bow(v)) ** 0.35;
    return rise * (isCrossed ? Math.max(bow(u), bow(v)) : bow(v));
  };
  smoothGrid(brush, M.vault, (u, v) => [x + (2 * u - 1) * ahead, y + over(2 * u - 1, 2 * v - 1), z + (2 * v - 1) * aside], (u, v) => [2 * u - 1, 2 * v - 1], () => [0, isCushion ? 1 : -1, 0]);
}

export const skirtLow = (legs: number): number => M.skirt.opens * Math.abs(Math.sin(legs * Math.PI)) ** M.skirt.bends - M.skirt.drops;

export interface TurnedTrim {
  readonly at: Vec3;
  readonly profile: readonly Ring[];
  readonly sides: number;
}

export const domeTrims = ({ at, radius, rise, columns, thick }: DomePiece): Readonly<Record<'ring' | 'finial', TurnedTrim>> => ({
  ring: { at, profile: [[radius - thick, 0], [radius - thick - 0.4, 0.5], [radius - thick, 1]], sides: columns * 6 },
  finial: { at: add(at, [0, rise, 0]), profile: [[1.4, 0], [0.5, 1.4], [0.9, 2.4], [0.1, 5]], sides: 12 },
});

function drawDome(brush: Brush, gilt: Brush, piece: DomePiece): void {
  const { at: [x, y, z], radius, rise, columns, thick } = piece;
  const skin = (inner: number): void => {
    smoothGrid(brush, [columns * 8, 14], (u, v) => {
      const angle = u * TURN;
      const reach = (radius + inner) * Math.cos((v * Math.PI) / 2);
      return [x + Math.cos(angle) * reach, y + (rise + inner) * Math.sin((v * Math.PI) / 2), z + Math.sin(angle) * reach];
    }, (u, v) => [u, v], (at) => scale([at[0] - x, at[1] - y, at[2] - z], inner > 0 ? 1 : -1));
    smoothGrid(brush, [columns * 12, 5], (u, v) => {
      const angle = u * TURN;
      const low = skirtLow(u * columns);
      return [x + Math.cos(angle) * (radius + inner), y + low * (1 - v), z + Math.sin(angle) * (radius + inner)];
    }, (u, v) => [u, -1 - v], (at) => scale([at[0] - x, 0, at[2] - z], inner > 0 ? 1 : -1));
  };
  skin(-thick * 0.5);
  skin(thick * 0.5);
  for (const { at, profile, sides } of Object.values(domeTrims(piece))) turnedBody(gilt, at, profile, sides);
}

function bloom(brush: Brush, at: Vec3, out: Vec3, size: number, spin: number): void {
  const axis = normalize(out);
  const across = normalize(cross(Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], axis));
  const over = cross(axis, across);
  for (let petal = 0; petal < M.petals; petal++) {
    const way = (turn: number, reach: number, lift: number): Vec3 => add(at, add(scale(add(scale(across, Math.cos(turn)), scale(over, Math.sin(turn))), reach * size), scale(axis, lift * size)));
    const turn = spin + (petal / M.petals) * TURN;
    const wide = TURN / M.petals / 1.7;
    const points: readonly [Vec3, Vec3, Vec3, Vec3] = [at, way(turn - wide, 0.7, 0.35), way(turn, 1.05, 0.28), way(turn + wide, 0.7, 0.35)];
    const spots = [[0, 0], [0.7, -1], [1, 0], [0.7, 1]] as const;
    const normal = normalize(add(axis, scale(add(scale(across, Math.cos(turn)), scale(over, Math.sin(turn))), -0.35)));
    const corners = points.map((point, index) => ({ at: point, normal, on: spots[index]! }));
    grid(brush, [1, 1], (u, v) => corners[v === 0 ? u : 3 - u]!);
  }
}

function drawBlossoms({ data, finish }: Brush, { at: [x, y, z], half: [ahead, tall, aside], many, size }: BlossomPiece): void {
  for (let index = 0; index < many; index++) {
    const height = 1 - (1.25 * (index + 0.5)) / many;
    const ring = Math.sqrt(Math.max(0, 1 - height * height));
    const turn = index * M.golden;
    const out: Vec3 = [Math.cos(turn) * ring, height, Math.sin(turn) * ring];
    const push = 0.82 + 0.3 * share(index, 1);
    const dice = share(index, 3);
    bloom({ data, finish, dice }, [x + out[0] * ahead * push, y + out[1] * tall * push, z + out[2] * aside * push], add(out, [0, 0.35, 0]), size * (0.8 + 0.7 * share(index, 2)), turn);
  }
}

function drawGarland({ data, finish }: Brush, { at: [x, y, z], radius, tall, turns, many, size }: GarlandPiece): void {
  for (let index = 0; index < many; index++) {
    const along = index / many;
    const turn = along * turns * TURN + (share(index, 5) - 0.5) * 0.9;
    const out: Vec3 = [Math.cos(turn), 0.15, Math.sin(turn)];
    bloom({ data, finish, dice: share(index, 6) }, [x + out[0] * radius, y + along * tall + (share(index, 7) - 0.5) * 1.1, z + out[2] * radius], out, size * (0.7 + 0.9 * share(index, 8)), turn * 3);
  }
}

export interface AngelShape {
  readonly turned: readonly TurnedTrim[];
  readonly arms: readonly { readonly from: Vec3; readonly to: Vec3; readonly thick: number }[];
  readonly feathers: readonly { readonly side: number; readonly corners: readonly [Vec3, Vec3, Vec3, Vec3] }[];
}

export function angelShape({ at: [x, y, z], tall: t, faces }: AngelPiece): AngelShape {
  const sized = (profile: readonly Ring[]): readonly Ring[] => profile.map(([radius, height]) => [radius * t, height * t]);
  return {
    turned: [
      { at: [x, y, z], profile: sized([[0.17, 0], [0.15, 0.1], [0.1, 0.34], [0.075, 0.5], [0.095, 0.62], [0.1, 0.7], [0.045, 0.77], [0.035, 0.8]]), sides: 18 },
      { at: [x, y + 0.8 * t, z], profile: sized([[0, 0], [0.045, 0.02], [0.058, 0.065], [0.045, 0.11], [0, 0.13]]), sides: 12 },
    ],
    arms: SIDES.flatMap((side) => {
      const elbow: Vec3 = [x + side * 0.12 * t, y + 0.5 * t, z + faces * 0.05 * t];
      return [
        { from: [x + side * 0.09 * t, y + 0.69 * t, z], to: elbow, thick: 0.028 * t },
        { from: elbow, to: [x + side * 0.02 * t, y + 0.58 * t, z + faces * 0.14 * t], thick: 0.022 * t },
      ] as const;
    }),
    feathers: SIDES.flatMap((side) => Array.from({ length: M.feathers }, (_, feather) => {
      const part = feather / (M.feathers - 1);
      const root: Vec3 = [x + side * (0.04 + 0.2 * part) * t, y + (0.66 + 0.3 * Math.sin(part * 2.4)) * t, z - faces * (0.1 + 0.06 * part) * t];
      const tip: Vec3 = add(root, [side * (0.03 + 0.16 * part) * t, -(0.5 - 0.22 * part) * t, -faces * 0.05 * t]);
      const wide = 0.035 * t;
      return { side, corners: [add(root, [-side * wide, 0, 0]), add(root, [side * wide, 0.01 * t, 0]), add(tip, [side * wide * 0.7, 0, 0]), add(tip, [-side * wide * 0.3, 0, 0])] as const };
    })),
  };
}

function drawAngel(brush: Brush, piece: AngelPiece): void {
  const { turned, arms, feathers } = angelShape(piece);
  for (const { at, profile, sides } of turned) turnedBody(brush, at, profile, sides);
  for (const { from, to, thick } of arms) rod(brush, from, to, thick, M.rod);
  for (const { side, corners } of feathers) flat(brush, corners, [side * 0.3, 0.2, piece.faces]);
}

function drawSheet(brush: Brush, { at: [x, y, z], runs, wide, tall, leans, finish }: SheetPiece): void {
  const cells = finish === 'drape' ? ([32, 10] as const) : ([2, 1] as const);
  grid(brush, cells, (u, v) => {
    const along = (2 * u - 1) * wide;
    const at: Vec3 = runs === 'ahead' ? [x + along, y + v * tall, z + v * leans] : [x + v * leans, y + v * tall, z + along];
    return { at, normal: runs === 'ahead' ? [0, 0, 1] : [1, 0, 0], on: [u, v] };
  });
}

function drawShaft(brush: Brush, { at: [x, y, z], wide, tall, lies }: ShaftPiece): void {
  const sides = 24;
  grid(brush, [sides, 1], (u, v) => {
    const angle = u * TURN;
    const at: Vec3 = lies ? [x + Math.cos(angle) * wide, y, z + Math.sin(angle) * tall] : [x + Math.cos(angle) * wide, y + Math.sin(angle) * tall, z];
    return { at, normal: lies ? [Math.cos(angle), 0, Math.sin(angle)] : [Math.cos(angle), Math.sin(angle), 0], on: [u, v] };
  });
}

function drawHoop(brush: Brush, { at: [x, y, z], radius, deep, thick, leans, finish }: HoopPiece): void {
  const isMeasured = finish === 'ring';
  const [cos, sin] = [Math.cos(leans), Math.sin(leans)];
  const leant = ([a, b, c]: Vec3): Vec3 => [a * cos - b * sin, a * sin + b * cos, c];
  const spot = (u: number, reach: number, side: number): Vec3 => leant([side * deep, Math.cos(u * TURN) * reach, Math.sin(u * TURN) * reach]);
  const outer = radius + thick;
  const ring = (reach: readonly [number, number], ends: readonly [number, number], normal: (u: number) => Vec3): void => grid(brush, [M.hoop, thick > 20 ? 4 : 1], (u, v) => {
    const r = reach[0] + (reach[1] - reach[0]) * v;
    const at = spot(u, r, ends[0] + (ends[1] - ends[0]) * v);
    return { at: [x + at[0], y + at[1], z + at[2]], normal: leant(normal(u)), on: isMeasured && reach[0] === reach[1] ? [u * TURN * r, (2 * v - 1) * deep] : [Math.cos(u * TURN) * r, Math.sin(u * TURN) * r] };
  });
  for (const side of SIDES) ring([radius, outer], [side, side], () => [side, 0, 0]);
  ring([radius, radius], [-1, 1], (u) => [0, -Math.cos(u * TURN), -Math.sin(u * TURN)]);
  ring([outer, outer], [-1, 1], (u) => [0, Math.cos(u * TURN), Math.sin(u * TURN)]);
}

export interface PieceMeshes {
  readonly solid: Readonly<Record<AirshipSeen, Float32Array<ArrayBuffer>>>;
  readonly veiled: Float32Array<ArrayBuffer>;
}

const FINEST = partLevels[0]!;
export const flattened = (pieces: readonly Piece[]): readonly Piece[] => pieces.flatMap((piece) => (piece.form === 'block' ? flattened(piece.pieces.map((each) => movedBy(each, piece.at))) : [piece]));

export const turnedAs = ({ profile }: TurnedPiece, { misses }: PartLevel = FINEST): { readonly outline: readonly Ring[]; readonly sides: number } => ({
  outline: simplified(profile, misses),
  sides: roundness(Math.max(...profile.map(([radius]) => radius)), misses),
});

function drawTurned(brush: Brush, piece: TurnedPiece, level: PartLevel): void {
  const { outline, sides } = turnedAs(piece, level);
  turnedBody(brush, piece.at, outline, sides);
}

const fewer = <Strewn extends BlossomPiece | GarlandPiece>({ keeps }: PartLevel, piece: Strewn): Strewn => ({ ...piece, many: Math.ceil(piece.many * keeps), size: piece.size / Math.sqrt(keeps) });

export function meshOf(pieces: readonly Piece[], level: PartLevel = FINEST): PieceMeshes {
  const drawn: Readonly<Record<AirshipSeen | 'veiled', number[]>> = { whole: [], detail: [], fine: [], veiled: [] };
  flattened(pieces).forEach((piece, index) => {
    if (piece.isUnseen) return;
    const data = drawn[isVeiled(piece.finish) ? 'veiled' : piece.seen];
    const brush: Brush = { data, finish: piece.finish, dice: share(index, 0) };
    switch (piece.form) {
      case 'box': return block(brush, piece.at, piece.half, piece.tall);
      case 'turned': return drawTurned(brush, piece, level);
      case 'run': return runBody(brush, piece.at, { ...piece, outline: simplified(piece.outline, level.misses) });
      case 'arch': return drawArch(brush, { ...brush, finish: piece.rim }, piece);
      case 'flight': return drawFlight(brush, { ...brush, finish: 'carpet' }, piece);
      case 'wedge': return drawWedge(brush, piece);
      case 'vault': return drawVault(brush, piece);
      case 'dome': return drawDome(brush, { ...brush, finish: 'gilt' }, piece);
      case 'blossoms': return drawBlossoms(brush, fewer(level, piece));
      case 'garland': return drawGarland(brush, fewer(level, piece));
      case 'angel': return drawAngel(brush, piece);
      case 'sheet': return drawSheet(brush, piece);
      case 'strut': return rod(brush, piece.at, add(piece.at, piece.to), piece.thick, M.rod);
      case 'shaft': return drawShaft(brush, piece);
      case 'hoop': return drawHoop(brush, piece);
    }
  });
  const laid = (numbers: readonly number[]): Float32Array<ArrayBuffer> => new Float32Array(numbers);
  return { solid: { whole: laid(drawn.whole), detail: laid(drawn.detail), fine: laid(drawn.fine) }, veiled: laid(drawn.veiled) };
}
