/** @central The shapes of a chalet, one function for each kind of solid, all of them laid for one pixel: how wide that is in metres says how many sides a thing gets, which of its bends are worth a corner and which edges are still worth rounding, so a bowl before the lens is round and a house across the bay is boxes, by the same formula and with no list of copies. Wood that was sawn or hewn is a worn stick (mappings/geometry/sawn-form.ts) whose kind hangs on its finish: what lies outdoors frays and cups, a hewn beam keeps the waver of the axe, and what a joiner made only loses its edges. Logs swell like the limbs they were, and a leaf or a petal is a bent sheet. Feet hollow sawn wood where the house says they walk. A corner carries its place, its facing and where it lies on its face in metres; wood says instead where it lies in the stick it was cut from: across its wide side, through it, and along the grain. */
import { BOUND, boundFaces, chanceOf, cornersPerBow, edgeRises, layLimb, type LimbLine, SHEET_LEAVES, type SheetForm, sheetOf, straightened, WOOD_FORMS, wornStick } from '../../mappings/geometry/index.ts';
import { cross, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Axis, type Block, CHALET_FINISHES, type Cloth, type Cushion, type FinishName, isWooden, type Leaf, type Panel, type Rod, type Slope, type Solid, stickOf, type Turned } from '../../world/chalet/index.ts';
import { type Corner, type Emit, type Grained, isMasonry, isWorth, type Laying, type Pair, placedBy, posed } from './chalet-laying.ts';
import { stoneFaces } from './chalet-masonry.ts';

export const CHALET_SHAPES = { plainUnder: 0.012, sharp: 0.72, cushion: { bend: 2, flat: 4, flatHalf: 0.1 }, turnedStrays: 0.8, log: { around: 14, along: 3 }, folds: { finest: 8, fewest: 2 } } as const;

const LOGS: readonly FinishName[] = ['bark', 'logEnd'];
const LEAVES: Readonly<Record<Leaf['form'], SheetForm>> = { leaf: SHEET_LEAVES.blade, petal: SHEET_LEAVES.petal };
const others = (axis: Axis): readonly [Axis, Axis] => (axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1]);
const flatCorners = (points: readonly Vec3[], normal: Vec3, on: readonly Pair[]): readonly Corner[] => points.map((at, nth) => ({ at, normal, on: on[nth]! }));

const grainAxes = (half: Vec3, runs: Axis): readonly [wide: Axis, thin: Axis, runs: Axis] => {
  const [one, other] = others(runs);
  return half[one] >= half[other] ? [one, other, runs] : [other, one, runs];
};

const grainedAlong = (half: Vec3, runs: Axis): Grained => {
  const [wide, thin] = grainAxes(half, runs);
  return (at) => [at[wide], at[thin], at[runs]];
};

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

function stickFaces({ half, finish, runs = longest(half), ...pose }: Block, { pixel, own, trodden, emit }: Laying): void {
  const [wide, thin] = grainAxes(half, runs);
  const placed = ([across, through, along]: Vec3): Vec3 => {
    const at = [0, 0, 0];
    [at[wide], at[thin], at[runs]] = [across, through, along];
    return at as unknown as Vec3;
  };
  const standing = placedBy(pose);
  const isTrodden = thin === 1 && !pose.leans;
  const feet = (across: number, along: number): number => trodden(standing(placed([across, half[1], along])));
  const { corners, triangles } = wornStick(stickOf(finish), { half: [half[wide], half[thin], half[runs]], own }, { pixel, ...(isTrodden && { trodden: feet }) });
  const laid = posed(pose, emit);
  const told = corners.map(({ at, normal }): Corner => ({ at: placed(at), normal: placed(normal), on: [at[2], at[0]], grain: at }));
  for (let nth = 0; nth < triangles.length; nth += 3) laid([told[triangles[nth]!]!, told[triangles[nth + 1]!]!, told[triangles[nth + 2]!]!]);
}

const courseOn = ([x, y, z]: Vec3) => (at: Vec3, axis: Axis): Pair => grainOn(2)([at[0] + x, at[1] + y, at[2] + z], axis);

const ROUND_BACK = { fewest: 1, most: 4 } as const;

function bookFaces({ half, bound, ...pose }: Block & Required<Pick<Block, 'bound'>>, { pixel, emit }: Laying): void {
  const [deep, tall, wide] = [half[0] * 2, half[1] * 2, half[2] * 2];
  const pieces = Math.min(ROUND_BACK.most, Math.max(ROUND_BACK.fewest, Math.ceil(Math.sqrt((wide * BOUND.bulge) / pixel))));
  const laid = posed(pose, emit);
  boundFaces({ wide, tall, deep, leans: bound.leans, bares: [-1, 1] }, pieces, (corners) => laid(corners.map(({ at: [along, up, out], normal: [beside, over, ahead] }): Corner => ({ at: [out + half[0], up - half[1], along], normal: [ahead, over, beside], on: over > 0.5 ? [along, out] : [up, along + out] }))));
}

function blockFaces(solid: Block, laying: Laying): void {
  if (solid.bound) return bookFaces({ ...solid, bound: solid.bound }, laying);
  const { half, round = 0, finish, runs = longest(half), fits = false, ...pose } = solid;
  if (isMasonry(finish) && isWorth(CHALET_FINISHES[finish].deep, laying.pixel)) return stoneFaces(solid, laying);
  const isRound = Math.min(...half) > CHALET_SHAPES.plainUnder && isWorth(round, laying.pixel);
  if (isRound && isWooden(finish)) return stickFaces({ ...solid, runs }, laying);
  const onOf = fits ? (at: Vec3, axis: Axis): Pair => {
    const [one, other] = axis === 0 ? [2, 1] as const : others(axis);
    return [(at[one] / half[one] + 1) / 2, (at[other] / half[other] + 1) / 2];
  } : isMasonry(finish) ? courseOn(pose.at) : grainOn(runs);
  const laid = posed(pose, laying.emit, grainedAlong(half, runs));
  if (isRound) return roundedBox(half, Math.min(round, Math.min(...half) * 0.98), [1, 1], 0, onOf, laid);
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

function cushionFaces({ half, round, puffs, ...rest }: Cushion, laying: Laying): void {
  if (!isWorth(round, laying.pixel)) return blockFaces({ ...rest, shape: 'block', half }, laying);
  const { bend, flat, flatHalf } = CHALET_SHAPES.cushion;
  const detail: Pair = [Math.min(bend, Math.ceil(cornersPerBow(round, laying.pixel) / 8)), Math.min(flat, Math.ceil(Math.max(...half) / flatHalf), Math.round(cornersPerBow(puffs * Math.min(...half), laying.pixel, 1)))];
  const runs = longest(half);
  roundedBox(half, Math.min(round, Math.min(...half) * 0.98), detail, puffs, grainOn(runs), posed(rest, laying.emit, grainedAlong(half, runs)));
}

function leafFaces({ long, wide, form, ...pose }: Leaf, { pixel, own, emit }: Laying): void {
  const { corners, triangles } = sheetOf(LEAVES[form], { slim: wide / long, metres: long, pixel, own });
  const laid = posed(pose, emit);
  const told = corners.map(({ at: [along, aside, up], normal }): Corner => ({
    at: [(along - 0.5) * long, up * long, aside * long],
    normal: [normal[0], normal[2], normal[1]],
    on: [(along - 0.5) * long, aside * long],
  }));
  for (let nth = 0; nth < triangles.length; nth += 3) laid([told[triangles[nth]!]!, told[triangles[nth + 1]!]!, told[triangles[nth + 2]!]!]);
}

const sidesFor = (radius: number, pixel: number): number => Math.ceil(cornersPerBow(radius, pixel * CHALET_SHAPES.turnedStrays));

function turnedFaces({ outline: whole, oval = 1, faces = 'up', ...pose }: Turned, { pixel, emit }: Laying): void {
  const outline = straightened(whole, pixel);
  const sides = sidesFor(Math.max(...outline.map(([radius]) => radius)), pixel);
  const laid = posed(pose, emit, ([x, y, z]) => (faces === 'up' ? [x, z, y] : [y, z, x]));
  const facings = outline.slice(1).map(([radius, up], nth): Pair => {
    const [before, under] = outline[nth]!;
    const long = Math.max(1e-6, Math.hypot(radius - before, up - under));
    return [(up - under) / long, (before - radius) / long];
  });
  const blended = (nth: number, beside: number): Pair => {
    const [own, next] = [facings[nth]!, facings[beside]];
    if (!next || own[0] * next[0] + own[1] * next[1] < CHALET_SHAPES.sharp) return own;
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

function logFaces({ path, thick, ...pose }: Rod, { pixel, emit }: Laying): void {
  const [from, to] = [path[0]!, path.at(-1)!];
  const metres = length(sub(to, from));
  const heading = scale(sub(to, from), 1 / metres);
  const across = normalize(cross(Math.abs(heading[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], heading));
  const over = cross(heading, across);
  const line: LimbLine = { metres, stout: thick, own: chanceOf(...across.map((value, axis) => Math.round(value * from[axis]! * 1e4))), ringAt: (share) => ({ at: from.map((value, axis) => value + heading[axis]! * metres * share) as unknown as Vec3, heading, across, over, girth: thick, along: metres * share }) };
  const { rings, around, offsets, normals } = layLimb(line, { form: WOOD_FORMS.log, seen: { first: pixel, last: pixel }, bends: [0, 1], most: CHALET_SHAPES.log });
  const laid = posed(pose, emit);
  const cornerAt = (row: number, side: number): Corner => {
    const first = (row * around + (side % around)) * 3;
    const [x, y, z] = offsets.subarray(first, first + 3) as unknown as Vec3;
    const ring = rings[row]!;
    const offset: Vec3 = [x, y, z];
    const spread = (way: Vec3): number => way[0] * x + way[1] * y + way[2] * z;
    return { at: ring.at.map((value, axis) => value + offset[axis]!) as unknown as Vec3, normal: [...normals.subarray(first, first + 3)] as unknown as Vec3, on: [ring.along, (side / around) * 2 * Math.PI * thick], grain: [spread(across), spread(over), ring.along] };
  };
  for (let row = 1; row < rings.length; row++) for (let side = 0; side < around; side++) laid([cornerAt(row - 1, side), cornerAt(row - 1, side + 1), cornerAt(row, side + 1), cornerAt(row, side)]);
  for (const [row, normal] of [[0, scale(heading, -1)], [rings.length - 1, heading]] as const) laid(Array.from({ length: around }, (_, side) => ({ ...cornerAt(row, side), normal })));
}

function barFaces(path: readonly Vec3[], thick: number, sides: number, laid: Emit): void {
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

function rodFaces({ path: whole, thick, finish, corners: sides, ...rest }: Rod, laying: Laying): void {
  const { pixel, emit } = laying;
  if (LOGS.includes(finish)) return logFaces({ path: whole, thick, finish, ...rest }, laying);
  return barFaces(straightened(whole, pixel), thick, sides ?? sidesFor(thick, pixel), posed(rest, emit));
}


function clothFaces({ path: whole, wide, folds, deep, hollow = 0, ...pose }: Cloth, { pixel, emit }: Laying): void {
  const { finest, fewest } = CHALET_SHAPES.folds;
  const laid = posed(pose, emit);
  const path = straightened(whole, pixel);
  const perBow = (high: number): number => Math.min(finest, Math.max(fewest, cornersPerBow(high, pixel, fewest)));
  const columns = Math.ceil(Math.max(1, folds * perBow(deep), isWorth(hollow, pixel) ? perBow(hollow) : 0));
  const runs = path.reduce<readonly number[]>((sums, [x, y], row) => [...sums, row === 0 ? 0 : sums[row - 1]! + Math.hypot(x - path[row - 1]![0], y - path[row - 1]![1])], []);
  const hung = Math.max(...path.map(([, y]) => y));
  const placeAt = (row: number, column: number): Vec3 => {
    const [x, y] = path[row]!;
    const [before, after] = [path[Math.max(0, row - 1)]!, path[Math.min(path.length - 1, row + 1)]!];
    const size = Math.max(1e-6, Math.hypot(after[0] - before[0], after[1] - before[1]));
    const share = column / columns;
    const wave = deep * (Math.sin(share * folds * 2 * Math.PI + 0.7 * Math.sin(share * 9)) + 0.35 * Math.sin(share * folds * 5.1 + (hung - y) * 2.2)) * (0.6 + 0.4 * Math.min(1, hung - y)) + hollow * edgeRises(runs[row]! / runs.at(-1)!, share);
    return [x + (wave * (after[1] - before[1])) / size, y - (wave * (after[0] - before[0])) / size, (share - 0.5) * wide];
  };
  const cornerAt = (row: number, column: number): Corner => {
    const along = sub(placeAt(Math.min(path.length - 1, row + 1), column), placeAt(Math.max(0, row - 1), column));
    const across = sub(placeAt(row, Math.min(columns, column + 1)), placeAt(row, Math.max(0, column - 1)));
    return { at: placeAt(row, column), normal: normalize(cross(across, along)), on: [runs[row]!, (column / columns) * wide] };
  };
  for (let row = 1; row < path.length; row++) for (let column = 1; column <= columns; column++) laid([cornerAt(row - 1, column - 1), cornerAt(row - 1, column), cornerAt(row, column), cornerAt(row, column - 1)]);
}

function panelFaces({ outline, thick, runs = 'up', ...pose }: Panel, { emit }: Laying): void {
  const laid = posed(pose, emit, ([x, y, z]) => (runs === 'up' ? [z, x, y] : [y, x, z]));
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

function slopeFaces({ x: [x0, x1], down: [d0, d1], over: [o0, o1], side, runs }: Slope, { house: { slopeLong, topAt, plan: { roof } }, emit }: Laying): void {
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

export function facesOf(solid: Solid, laying: Laying): void {
  switch (solid.shape) {
    case 'block': return blockFaces(solid, laying);
    case 'cushion': return cushionFaces(solid, laying);
    case 'leaf': return leafFaces(solid, laying);
    case 'turned': return turnedFaces(solid, laying);
    case 'rod': return rodFaces(solid, laying);
    case 'cloth': return clothFaces(solid, laying);
    case 'panel': return panelFaces(solid, laying);
    case 'slope': return slopeFaces(solid, laying);
  }
}
