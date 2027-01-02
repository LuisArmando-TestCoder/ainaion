/** @central The faces of a chalet, solid by solid. Every edge of a block is rounded, because no edge in a real room is sharp, a cushion swells and is creased at its seam, what is turned is smooth where its outline bends gently and sharp where it turns, and cloth hangs in folds. A corner carries its place, its facing, where it lies on its face in metres, and its finish with the dice of its solid. Wood is solid, so a corner of wood says instead where it lies in the stick it was cut from: across its wide side, through it, and along the grain. A solid is laid in the mesh of the distance from which its size can still be told (`CHALET_MESH.seen`), so what is too small to be seen is never drawn. */
import { cross, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Axis, type Block, type Chalet, CHALET_FINISHES, type Cloth, type Cushion, FINISH_NAMES, type FinishName, type House, type Matter, type Panel, type Piece, type Rod, type Seen, type Slope, type Solid, type Turned } from '../../world/chalet/index.ts';
import { WORK_VERTEX_FLOATS } from '../work-shapes.ts';

export const CHALET_MESH = { seen: { fine: 0.1, small: 0.25, detail: 0.7 }, sides: { finest: 18, fewest: 6, over: 0.35 }, plainUnder: 0.012, castFrom: 0.16, sharp: 0.72, spreads: 7.3, dice: 0.99, cushion: { fine: [1, 1], small: [2, 2], large: [2, 4], smallUnder: 0.3, lensUnder: 0.045, lensSides: 6 } } as const;

type Pair = readonly [number, number];

const MASONRY: readonly Matter[] = ['rubble', 'soot'];
const WOODEN: readonly Matter[] = ['timber', 'bark'];
const isOneOf = (finish: FinishName, matters: readonly Matter[]): boolean => matters.includes(CHALET_FINISHES[finish].made);

interface Corner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly on: Pair;
  readonly grain?: Vec3;
}

type Grained = (at: Vec3) => Vec3;

type Emit = (corners: readonly Corner[]) => void;

const diceOf = ([x, y, z]: Vec3, own: number): number => {
  const mixed = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + own * 4.71) * 43758.5453;
  return mixed - Math.floor(mixed);
};

const others = (axis: Axis): readonly [Axis, Axis] => (axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1]);
const flatCorners = (points: readonly Vec3[], normal: Vec3, on: readonly Pair[]): readonly Corner[] => points.map((at, nth) => ({ at, normal, on: on[nth]! }));

const grainedAlong = (half: Vec3, runs: Axis): Grained => {
  const [one, other] = others(runs);
  const [wide, thin] = half[one] >= half[other] ? [one, other] : [other, one];
  return (at) => [at[wide], at[thin], at[runs]];
};

function posed({ at, turn = 0 }: Pick<Solid, 'at' | 'turn'>, leans: number, emit: Emit, grained?: Grained): Emit {
  const [cos, sin, up, over] = [Math.cos(turn), Math.sin(turn), Math.cos(leans), Math.sin(leans)];
  const way = ([x, y, z]: Vec3): Vec3 => {
    const [ahead, high] = [x * up - y * over, x * over + y * up];
    return [ahead * cos - z * sin, high, ahead * sin + z * cos];
  };
  return (corners) => emit(corners.map(({ at: place, normal, on, grain = grained?.(place) }) => {
    const [x, y, z] = way(place);
    return { at: [x + at[0], y + at[1], z + at[2]], normal: way(normal), on, ...(grain && { grain }) };
  }));
}

const longest = (half: Vec3): Axis => (half[1] > half[0] && half[1] >= half[2] ? 1 : half[2] > half[0] ? 2 : 0);

function edgesOf(half: number, round: number, [bend, flat]: Pair): readonly number[] {
  const inner = half - round;
  const arc = Array.from({ length: bend }, (_, step) => inner + round * Math.tan(((step + 1) / bend) * (Math.PI / 4)));
  const middle = Array.from({ length: flat + 1 }, (_, step) => -inner + (2 * inner * step) / flat);
  return [...arc.toReversed().map((edge) => -edge), ...middle, ...arc];
}

function roundedBox(half: Vec3, round: number, detail: Pair, puffs: number, onOf: (at: Vec3, axis: Axis) => Pair, emit: Emit): void {
  const thin = Math.min(...half);
  const cornerAt = (cube: Vec3, axis: Axis): Corner => {
    const away = cube.map((value, nth) => value - Math.max(round - half[nth]!, Math.min(half[nth]! - round, value))) as unknown as Vec3;
    const facing = normalize(away);
    const at = cube.map((value, nth) => value - away[nth]! + facing[nth]! * round) as unknown as Vec3;
    const share = at.map((value, nth) => 1 - (value / half[nth]!) ** 2) as unknown as Vec3;
    const swells = (nth: Axis): number => {
      const [one, other] = others(nth);
      return puffs * thin * Math.max(0, share[one]) * Math.max(0, share[other]);
    };
    const swollen = ([0, 1, 2] as const).map((nth) => at[nth] + facing[nth] * swells(nth)) as unknown as Vec3;
    const leaning = ([0, 1, 2] as const).map((nth) => facing[nth] + others(nth).reduce<number>((sum, from) => sum + (Math.abs(facing[from]) * 2 * puffs * thin * at[nth]) / half[nth] ** 2, 0)) as unknown as Vec3;
    return { at: swollen, normal: normalize(leaning), on: onOf(swollen, axis) };
  };
  for (const axis of [0, 1, 2] as const) {
    const [one, other] = others(axis);
    const [across, along] = [edgesOf(half[one], round, detail), edgesOf(half[other], round, detail)];
    for (const side of [-1, 1]) {
      const rows = along.map((b) => across.map((a) => {
        const cube = [0, 0, 0];
        [cube[axis], cube[one], cube[other]] = [side * half[axis], a, b];
        return cornerAt(cube as unknown as Vec3, axis);
      }));
      for (let row = 1; row < rows.length; row++) for (let column = 1; column < across.length; column++) emit([rows[row - 1]![column - 1]!, rows[row - 1]![column]!, rows[row]![column]!, rows[row]![column - 1]!]);
    }
  }
}

const grainOn = (runs: Axis) => (at: Vec3, axis: Axis): Pair => {
  const [one, other] = others(axis);
  return other === runs ? [at[other], at[one]] : [at[one], at[other]];
};

function blockFaces({ half, round = 0, finish, runs = isOneOf(finish, MASONRY) ? 2 : longest(half), leans = 0, fits = false, ...pose }: Block, emit: Emit): void {
  const onOf = fits ? (at: Vec3, axis: Axis): Pair => {
    const [one, other] = axis === 0 ? [2, 1] as const : others(axis);
    return [(at[one] / half[one] + 1) / 2, (at[other] / half[other] + 1) / 2];
  } : grainOn(runs);
  const laid = posed(pose, leans, emit, grainedAlong(half, runs));
  if (round > 0 && Math.min(...half) > CHALET_MESH.plainUnder) return roundedBox(half, Math.min(round, Math.min(...half) * 0.98), [1, 1], 0, onOf, laid);
  for (const axis of [0, 1, 2] as const) for (const side of [-1, 1]) {
    const [one, other] = others(axis);
    const points = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]): Vec3 => {
      const at = [0, 0, 0];
      [at[axis], at[one], at[other]] = [side * half[axis], a * half[one], b * half[other]];
      return at as unknown as Vec3;
    });
    const normal: Vec3 = [axis === 0 ? side : 0, axis === 1 ? side : 0, axis === 2 ? side : 0];
    laid(flatCorners(points, normal, points.map((at) => onOf(at, axis))));
  }
}

function lensFaces([wide, thick, deep]: Vec3, emit: Emit): void {
  const { lensSides } = CHALET_MESH.cushion;
  const rimAt = (nth: number, side: number): Corner => {
    const angle = (nth / lensSides) * 2 * Math.PI;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return { at: [wide * cos, 0, deep * sin], normal: normalize([cos, side, sin]), on: [wide * cos, deep * sin] };
  };
  for (const side of [-1, 1]) {
    const top: Corner = { at: [0, side * thick, 0], normal: [0, side, 0], on: [0, 0] };
    for (let nth = 0; nth < lensSides; nth++) emit([top, rimAt(nth, side), rimAt(nth + 1, side)]);
  }
}

function cushionFaces({ half, round, puffs, leans = 0, ...pose }: Cushion, emit: Emit): void {
  const size = Math.max(...half);
  const { fine, small, large, smallUnder, lensUnder } = CHALET_MESH.cushion;
  if (size < lensUnder) return lensFaces(half, posed(pose, leans, emit, grainedAlong(half, longest(half))));
  roundedBox(half, Math.min(round, Math.min(...half) * 0.98), size < CHALET_MESH.seen.fine ? fine : size < smallUnder ? small : large, puffs, grainOn(longest(half)), posed(pose, leans, emit, grainedAlong(half, longest(half))));
}

const sidesFor = (outline: Turned['outline']): number => {
  const { finest, fewest, over } = CHALET_MESH.sides;
  const widest = Math.max(...outline.map(([radius]) => radius));
  return Math.round(fewest + (finest - fewest) * Math.min(1, Math.sqrt(widest / over)));
};

function turnedFaces({ outline, sides = sidesFor(outline), oval = 1, faces = 'up', ...pose }: Turned, emit: Emit): void {
  const laid = posed(pose, 0, emit, ([x, y, z]) => (faces === 'up' ? [x, z, y] : [y, z, x]));
  const facings = outline.slice(1).map(([radius, up], nth): Pair => {
    const [before, under] = outline[nth]!;
    const long = Math.max(1e-6, Math.hypot(radius - before, up - under));
    return [(up - under) / long, (before - radius) / long];
  });
  const blended = (nth: number, beside: number): Pair => {
    const [own, next] = [facings[nth]!, facings[beside]];
    if (!next || own[0] * next[0] + own[1] * next[1] < CHALET_MESH.sharp) return own;
    const size = Math.hypot(own[0] + next[0], own[1] + next[1]);
    return [(own[0] + next[0]) / size, (own[1] + next[1]) / size];
  };
  const stood = (out: number, turn: number, up: number, wide: number): Vec3 => (faces === 'up' ? [out * Math.cos(turn) * wide, up, out * Math.sin(turn)] : [up, out * Math.cos(turn) * wide, out * Math.sin(turn)]);
  let run = 0;
  facings.forEach((_, nth) => {
    const [[r0, y0], [r1, y1]] = [outline[nth]!, outline[nth + 1]!];
    const [low, high] = [blended(nth, nth - 1), blended(nth, nth + 1)];
    const long = Math.hypot(r1 - r0, y1 - y0);
    const corner = (turn: number, isHigh: boolean): Corner => {
      const angle = (turn / sides) * 2 * Math.PI;
      const [radius, up, [out, rise]] = isHigh ? [r1, y1, high] : [r0, y0, low];
      return { at: stood(radius, angle, up, oval), normal: normalize(stood(out, angle, rise, 1 / oval)), on: [run + (isHigh ? long : 0), angle * Math.max(r0, r1)] };
    };
    for (let side = 0; side < sides; side++) laid([corner(side, false), corner(side + 1, false), corner(side + 1, true), corner(side, true)]);
    run += long;
  });
}

function rodFaces({ path, thick, sides = 7, ...pose }: Rod, emit: Emit): void {
  const laid = posed(pose, 0, emit);
  const ways = path.map((_, nth) => normalize(sub(path[Math.min(path.length - 1, nth + 1)]!, path[Math.max(0, nth - 1)]!)));
  const reference: Vec3 = ways.every(([, y]) => Math.abs(y) < 0.9) ? [0, 1, 0] : ways.every(([x]) => Math.abs(x) < 0.9) ? [1, 0, 0] : [0, 0, 1];
  let run = 0;
  const rings = path.map((at, nth) => {
    const across = normalize(cross(reference, ways[nth]!));
    const over = cross(ways[nth]!, across);
    if (nth > 0) run += length(sub(at, path[nth - 1]!));
    return Array.from({ length: sides + 1 }, (_, side): Corner => {
      const angle = (side / sides) * 2 * Math.PI;
      const normal = across.map((value, axis) => value * Math.cos(angle) + over[axis]! * Math.sin(angle)) as unknown as Vec3;
      return { at: at.map((value, axis) => value + normal[axis]! * thick) as unknown as Vec3, normal, on: [run, angle * thick], grain: [Math.cos(angle) * thick, Math.sin(angle) * thick, run] };
    });
  });
  for (let nth = 1; nth < rings.length; nth++) for (let side = 0; side < sides; side++) laid([rings[nth - 1]![side]!, rings[nth - 1]![side + 1]!, rings[nth]![side + 1]!, rings[nth]![side]!]);
  for (const [ring, way] of [[rings[0]!, scale(ways[0]!, -1)], [rings.at(-1)!, ways.at(-1)!]] as const) laid(ring.slice(0, sides).map(({ at, grain }, side) => ({ at, normal: way, on: [Math.cos(side) * thick, Math.sin(side) * thick], ...(grain && { grain }) })));
}

function clothFaces({ path, wide, folds, deep, ...pose }: Cloth, emit: Emit): void {
  const laid = posed(pose, 0, emit);
  const columns = Math.max(6, folds * 8);
  const hung = Math.max(...path.map(([, y]) => y));
  const placeAt = (row: number, column: number): Vec3 => {
    const [x, y] = path[row]!;
    const [before, after] = [path[Math.max(0, row - 1)]!, path[Math.min(path.length - 1, row + 1)]!];
    const size = Math.max(1e-6, Math.hypot(after[0] - before[0], after[1] - before[1]));
    const share = column / columns;
    const wave = deep * (Math.sin(share * folds * 2 * Math.PI + 0.7 * Math.sin(share * 9)) + 0.35 * Math.sin(share * folds * 5.1 + (hung - y) * 2.2)) * (0.6 + 0.4 * Math.min(1, hung - y));
    return [x + (wave * (after[1] - before[1])) / size, y - (wave * (after[0] - before[0])) / size, (share - 0.5) * wide];
  };
  const runs = path.reduce<readonly number[]>((sums, [x, y], row) => [...sums, row === 0 ? 0 : sums[row - 1]! + Math.hypot(x - path[row - 1]![0], y - path[row - 1]![1])], []);
  const cornerAt = (row: number, column: number): Corner => {
    const along = sub(placeAt(Math.min(path.length - 1, row + 1), column), placeAt(Math.max(0, row - 1), column));
    const across = sub(placeAt(row, Math.min(columns, column + 1)), placeAt(row, Math.max(0, column - 1)));
    return { at: placeAt(row, column), normal: normalize(cross(across, along)), on: [runs[row]!, (column / columns) * wide] };
  };
  for (let row = 1; row < path.length; row++) for (let column = 1; column <= columns; column++) laid([cornerAt(row - 1, column - 1), cornerAt(row - 1, column), cornerAt(row, column), cornerAt(row, column - 1)]);
}

function panelFaces({ outline, thick, runs = 'up', ...pose }: Panel, emit: Emit): void {
  const laid = posed(pose, 0, emit, ([x, y, z]) => (runs === 'up' ? [z, x, y] : [y, x, z]));
  if (outline.length < 3) return;
  const onOf = ([z, y]: Pair): Pair => (runs === 'up' ? [y, z] : [z, y]);
  for (const side of [-1, 1]) laid(flatCorners(outline.map(([z, y]): Vec3 => [(side * thick) / 2, y, z]), [side, 0, 0], outline.map(onOf)));
  outline.forEach(([z, y], nth) => {
    const [nextZ, nextY] = outline[(nth + 1) % outline.length]!;
    const long = Math.hypot(nextZ - z, nextY - y);
    if (long < 1e-6) return;
    laid(flatCorners([[-thick / 2, y, z], [thick / 2, y, z], [thick / 2, nextY, nextZ], [-thick / 2, nextY, nextZ]], [0, -(nextZ - z) / long, (nextY - y) / long], [[0, 0], [0, thick], [long, thick], [long, 0]]));
  });
}

function slopeFaces({ x: [x0, x1], down: [d0, d1], over: [o0, o1], side, runs }: Slope, { slopeLong, topAt, plan: { roof } }: House, emit: Emit): void {
  const out: Vec3 = [0, 1 / slopeLong, (side * roof.steep) / slopeLong];
  const downward: Vec3 = [0, -roof.steep / slopeLong, side / slopeLong];
  const at = (x: number, down: number, over: number): Vec3 => [x, topAt(0) + downward[1] * down + out[1] * over, downward[2] * down + out[2] * over];
  const on = (x: number, down: number): Pair => (runs === 'along' ? [x, down] : [down, x]);
  const grainOf = ([x, down, over]: Vec3): Vec3 => (runs === 'along' ? [down, over, x] : [x, over, down]);
  const face = (points: readonly (readonly [x: number, down: number, over: number])[], normal: Vec3): void => emit(flatCorners(points.map((point) => at(...point)), normal, points.map(([x, down, over]) => (Math.abs(normal[0]) > 0.5 ? [down, over] : normal === out || normal[1] === -out[1] ? on(x, down) : [x, over]))).map((corner, nth) => ({ ...corner, grain: grainOf(points[nth]!) })));
  face([[x0, d0, o1], [x1, d0, o1], [x1, d1, o1], [x0, d1, o1]], out);
  face([[x0, d0, o0], [x1, d0, o0], [x1, d1, o0], [x0, d1, o0]], scale(out, -1));
  face([[x0, d0, o0], [x0, d1, o0], [x0, d1, o1], [x0, d0, o1]], [-1, 0, 0]);
  face([[x1, d0, o0], [x1, d1, o0], [x1, d1, o1], [x1, d0, o1]], [1, 0, 0]);
  face([[x0, d0, o0], [x1, d0, o0], [x1, d0, o1], [x0, d0, o1]], scale(downward, -1));
  face([[x0, d1, o0], [x1, d1, o0], [x1, d1, o1], [x0, d1, o1]], downward);
}

function facesOf(solid: Solid, house: House, emit: Emit): void {
  switch (solid.shape) {
    case 'block': return blockFaces(solid, emit);
    case 'cushion': return cushionFaces(solid, emit);
    case 'turned': return turnedFaces(solid, emit);
    case 'rod': return rodFaces(solid, emit);
    case 'cloth': return clothFaces(solid, emit);
    case 'panel': return panelFaces(solid, emit);
    case 'slope': return slopeFaces(solid, house, emit);
  }
}

const hasOwnMeasure = (solid: Solid): boolean => solid.shape === 'block' && solid.fits === true;

function writtenInto(floats: number[], solid: Solid, dice: number): Emit {
  const finish = FINISH_NAMES.indexOf(solid.finish);
  const isSolid = isOneOf(solid.finish, WOODEN);
  const slides = hasOwnMeasure(solid) ? 0 : dice * CHALET_MESH.spreads;
  return (corners) => {
    for (let nth = 1; nth < corners.length - 1; nth++) for (const which of [0, nth, nth + 1]) {
      const { at, normal, on, grain } = corners[which]!;
      const lies = isSolid && grain ? grain : [on[0] + slides, on[1] + slides * 0.37, 0];
      floats.push(...at, ...normal, ...lies, finish + CHALET_MESH.dice * dice);
    }
  };
}

function reachOf(floats: readonly number[]): number {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let at = 0; at < floats.length; at += WORK_VERTEX_FLOATS) for (let axis = 0; axis < 3; axis++) {
    low[axis] = Math.min(low[axis]!, floats[at + axis]!);
    high[axis] = Math.max(high[axis]!, floats[at + axis]!);
  }
  return Math.max(...high.map((value, axis) => value - low[axis]!)) / 2;
}

const isTold = (solid: Solid): boolean => {
  switch (solid.shape) {
    case 'block':
    case 'cushion': return Math.max(...solid.half) > CHALET_MESH.castFrom;
    case 'turned': return Math.max(...solid.outline.map(([radius, up]) => Math.max(radius, up))) > CHALET_MESH.castFrom;
    case 'rod': return solid.thick > 0.02;
    default: return true;
  }
};

function plainly(solid: Solid): Solid {
  switch (solid.shape) {
    case 'block': return { ...solid, round: 0 };
    case 'cushion': return { shape: 'block', at: solid.at, half: solid.half, finish: solid.finish, turn: solid.turn ?? 0, leans: solid.leans ?? 0 };
    case 'turned': return { ...solid, sides: 7 };
    default: return solid;
  }
}

export function castingMesh(pieces: readonly Piece[], house: House): Float32Array<ArrayBuffer> {
  const floats: number[] = [];
  pieces.filter(({ seen }) => seen !== 'fine').forEach(({ solids }) => solids.filter(isTold).forEach((solid) => facesOf(plainly(solid), house, writtenInto(floats, solid, 0))));
  return new Float32Array(floats);
}

export const CHALET_LEVELS = ['whole', 'detail', 'small', 'fine'] as const;
export type ChaletLevel = (typeof CHALET_LEVELS)[number];
export type ChaletMeshes = Readonly<Record<ChaletLevel, Float32Array<ArrayBuffer>>>;

const levelOf = (reach: number, seen: Seen): ChaletLevel => {
  const { fine, small, detail } = CHALET_MESH.seen;
  if (seen === 'fine' || reach < fine) return 'fine';
  if (reach < small) return 'small';
  return reach < detail ? 'detail' : seen;
};

export function piecesMesh(pieces: readonly Piece[], house: House): ChaletMeshes {
  const laid: Record<ChaletLevel, number[]> = { whole: [], detail: [], small: [], fine: [] };
  pieces.forEach(({ solids, seen }, own) => solids.forEach((solid, nth) => {
    const floats: number[] = [];
    facesOf(solid, house, writtenInto(floats, solid, diceOf(solid.at, own + nth)));
    const level = laid[levelOf(reachOf(floats), seen)];
    for (const value of floats) level.push(value);
  }));
  return { whole: new Float32Array(laid.whole), detail: new Float32Array(laid.detail), small: new Float32Array(laid.small), fine: new Float32Array(laid.fine) };
}

export const chaletMesh = ({ pieces, house }: Chalet): ChaletMeshes => piecesMesh(pieces, house);

export function paneMesh({ pieces }: Pick<Chalet, 'pieces'>): Float32Array<ArrayBuffer> {
  return new Float32Array(pieces.flatMap(({ panes }) => panes.flatMap(({ corners }, own) => {
    if (corners.length < 3) return [];
    const normal = normalize(cross(sub(corners[1]!, corners[0]!), sub(corners[2]!, corners[0]!)));
    return Array.from({ length: corners.length - 2 }, (_, nth) => [corners[0]!, corners[nth + 1]!, corners[nth + 2]!].flatMap((at) => [...at, ...normal, 0, 0, diceOf(corners[0]!, own), 0])).flat();
  })));
}

export function flameMesh({ pieces }: Pick<Chalet, 'pieces'>): Float32Array<ArrayBuffer> {
  return new Float32Array(pieces.flatMap(({ flames }) => flames.flatMap(({ at, wide, tall }, own) =>
    ([[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const).flatMap(([side, up]) => [...at, side * wide, up * tall, 0, side, up, diceOf(at, own), 1]))));
}
