/** @central How stones are laid, as flat outlines counted in metres `[along, up]`. `coursesIn` fills a field with rows of uneven height whose upright joints never stand over each other. `archStones` are the wedges over a round opening with a taller key in the middle, `jambStones` the long and short blocks beside it. `openedBy` cuts a stone back to the edge of an opening. Every stone gets chances of its own (`own`, 0 to 1), and the same seed lays the same wall. */
export type Flat = readonly [along: number, up: number];

export interface LaidStone {
  readonly outline: readonly Flat[];
  readonly own: readonly [number, number, number];
}

export interface Courses {
  readonly along: readonly [number, number];
  readonly up: readonly [number, number];
  readonly tall: readonly [number, number];
  readonly long: readonly [number, number];
  readonly joint: number;
  readonly seed: number;
}

export interface RoundOpening {
  readonly half: number;
  readonly floor: number;
  readonly spring: number;
  readonly rise: number;
}

const APART = 0.24;
const TRIES = 7;

export const chanceOf = (...of: readonly number[]): number => {
  const mixed = Math.sin(of.reduce((sum, each, nth) => sum + each * (12.9898 + nth * 31.416), 4.1414)) * 43758.5453;
  return mixed - Math.floor(mixed);
};

const chancesOf = (...of: readonly number[]): LaidStone['own'] => [chanceOf(...of, 1), chanceOf(...of, 2), chanceOf(...of, 3)];
const between = ([least, most]: readonly [number, number], share: number): number => least + (most - least) * share;

function rowsIn({ up: [low, high], tall, seed }: Courses): readonly (readonly [number, number])[] {
  const rows: number[] = [];
  for (let at = low; at < high; at += rows[rows.length - 1]!) rows.push(between(tall, chanceOf(seed, rows.length)));
  const stretch = (high - low) / rows.reduce((sum, each) => sum + each, 0);
  let at = low;
  return rows.map((row) => [at, (at += row * stretch)] as const);
}

function jointsIn({ along: [from, to], long, seed }: Courses, row: number, below: readonly number[]): readonly number[] {
  const joints = [from];
  while (joints[joints.length - 1]! < to) {
    const last = joints[joints.length - 1]!;
    const tries = Array.from({ length: TRIES }, (_, nth) => last + between(long, chanceOf(seed, row, joints.length, nth)) * (joints.length === 1 ? 0.35 + 0.65 * chanceOf(seed, row) : 1));
    const roomAt = (joint: number): number => Math.min(APART * long[0], ...below.map((other) => Math.abs(other - joint)));
    joints.push(tries.reduce((best, each) => (roomAt(each) > roomAt(best) ? each : best)));
  }
  joints[joints.length - 1] = to;
  return joints;
}

export function coursesIn(courses: Courses): readonly LaidStone[] {
  const { joint, seed } = courses;
  let below: readonly number[] = [];
  return rowsIn(courses).flatMap(([low, high], row) => {
    const joints = jointsIn(courses, row, below);
    below = joints.slice(1, -1);
    return joints.slice(1).flatMap((end, nth): readonly LaidStone[] => {
      const [left, right] = [joints[nth]! + joint / 2, end - joint / 2];
      return right - left < joint * 3 ? [] : [{ outline: [[left, low + joint / 2], [right, low + joint / 2], [right, high - joint / 2], [left, high - joint / 2]], own: chancesOf(seed, row, nth) }];
    });
  });
}

const halfAt = ({ half, spring, rise }: RoundOpening, up: number): number => (up <= spring ? half : up >= spring + rise ? 0 : half * Math.sqrt(1 - ((up - spring) / rise) ** 2));

export function openedBy(opening: RoundOpening, { outline, own }: LaidStone, joint: number): readonly LaidStone[] {
  const [[left, low], [right], [, high]] = outline as unknown as readonly [Flat, Flat, Flat];
  const clear = high <= opening.floor ? 0 : halfAt(opening, Math.max(low, opening.floor));
  if (clear === 0) return [{ outline, own }];
  const pieces = [[left, Math.min(right, -clear - joint)], [Math.max(left, clear + joint), right]] as const;
  return pieces.filter(([from, to]) => to - from > joint * 3).map(([from, to]) => ({ outline: [[from, low], [to, low], [to, high], [from, high]], own }));
}

export function archStones({ half, spring, rise }: RoundOpening, { count, deep, key, joint, seed }: { readonly count: number; readonly deep: number; readonly key: number; readonly joint: number; readonly seed: number }): readonly LaidStone[] {
  const middle = (count - 1) / 2;
  return Array.from({ length: count }, (_, nth): LaidStone => {
    const own = chancesOf(seed, nth, 77);
    const outer = deep * (nth === middle ? key : 0.94 + 0.12 * own[0]);
    const spot = (turn: number, over: number, aside: number): Flat => [(half + over) * Math.cos(turn) - aside * Math.sin(turn), spring + (rise + over) * Math.sin(turn) + aside * Math.cos(turn)];
    const [from, to] = [(nth / count) * Math.PI, ((nth + 1) / count) * Math.PI];
    return { own, outline: [spot(from, 0, joint / 2), spot(from, outer, joint / 2), spot(to, outer, -joint / 2), spot(to, 0, -joint / 2)] };
  });
}

export function jambStones({ half, floor, spring }: RoundOpening, { tall, wide, joint, seed }: { readonly tall: number; readonly wide: readonly [number, number]; readonly joint: number; readonly seed: number }): readonly LaidStone[] {
  const rows = Math.max(1, Math.round((spring - floor) / tall));
  const high = (spring - floor) / rows;
  return [-1, 1].flatMap((side) => Array.from({ length: rows }, (_, row): LaidStone => {
    const [low, top] = [floor + row * high + joint / 2, floor + (row + 1) * high - joint / 2];
    const out = half + wide[row % 2]!;
    const [left, right] = side < 0 ? [-out, -half] : [half, out];
    return { own: chancesOf(seed, row, side + 5), outline: [[left, low], [right, low], [right, top], [left, top]] };
  }));
}
