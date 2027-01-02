/** @central Things that stand side by side in rows, such as books on their shelves, told by formula. Each has a width, a height, a depth and a few chances of its own, and nothing of it is stored. `rowedIn` lists them for whoever builds each one within reach, and `ROWED_WGSL` finds the one at a spot for whoever paints the whole row from afar. `sways` says how unevenly wide they are, as shares of `wide`: books are all as thick and hardly sway, bottles do. Both count with whole numbers, so they always speak of the same things and one can take the place of the other. */
export const ROWED = { sways: 0.5, seeds: 4096 } as const;

export interface Rowed {
  readonly from: number;
  readonly until: number;
  readonly chances: readonly [number, number, number, number];
}

const MIXED = [0x9e3779b1, 0x85ebca77, 0xc2b2ae3d, 0x27d4eb2f] as const;
const STIRRED = [0x2c1b3c6d, 0x297a2d39] as const;
const SHARES = 2 ** 24;

const rowedChance = (...of: readonly [seed: number, row: number, nth: number, which: number]): number => {
  let mixed = of.reduce((all, each, at) => all ^ Math.imul(each, MIXED[at]!), 0) >>> 0;
  mixed = Math.imul(mixed ^ (mixed >>> 15), STIRRED[0]) >>> 0;
  mixed = Math.imul(mixed ^ (mixed >>> 12), STIRRED[1]) >>> 0;
  return ((mixed ^ (mixed >>> 15)) >>> 8) / SHARES;
};

const startOf = (seed: number, row: number, nth: number, wide: number, sways: number): number => (nth === 0 ? 0 : (nth + sways * (rowedChance(seed, row, nth, 0) - 0.5)) * wide);

export interface RowOfThings {
  readonly seed: number;
  readonly row: number;
  readonly wide: number;
  readonly long: number;
  readonly sways?: number;
}

export function rowedIn({ seed, row, wide, long, sways = ROWED.sways }: RowOfThings): readonly Rowed[] {
  const all: Rowed[] = [];
  for (let nth = 0; startOf(seed, row, nth, wide, sways) < long; nth++) {
    const chance = (which: number): number => rowedChance(seed, row, nth, which);
    all.push({ from: startOf(seed, row, nth, wide, sways), until: Math.min(long, startOf(seed, row, nth + 1, wide, sways)), chances: [chance(1), chance(2), chance(3), chance(4)] });
  }
  return all;
}

export const ROWED_WGSL = `
struct Rowed {
  starts: f32,
  ends: f32,
  chances: vec4f,
}

fn rowedChance(seed: u32, row: u32, nth: u32, which: u32) -> f32 {
  var mixed = (seed * ${MIXED[0]}u) ^ (row * ${MIXED[1]}u) ^ (nth * ${MIXED[2]}u) ^ (which * ${MIXED[3]}u);
  mixed = (mixed ^ (mixed >> 15u)) * ${STIRRED[0]}u;
  mixed = (mixed ^ (mixed >> 12u)) * ${STIRRED[1]}u;
  return f32((mixed ^ (mixed >> 15u)) >> 8u) / ${SHARES}.0;
}

fn startOfRowed(seed: u32, row: u32, nth: u32, wide: f32, sways: f32) -> f32 {
  return select((f32(nth) + sways * (rowedChance(seed, row, nth, 0u) - 0.5)) * wide, 0.0, nth == 0u);
}

fn rowedAt(seed: u32, row: u32, along: f32, wide: f32, sways: f32) -> Rowed {
  let near = u32(max(along, 0.0) / wide);
  let isNext = along >= startOfRowed(seed, row, near + 1u, wide, sways);
  let isPast = near > 0u && along < startOfRowed(seed, row, near, wide, sways);
  let nth = select(select(near, near + 1u, isNext), near - 1u, isPast);
  return Rowed(startOfRowed(seed, row, nth, wide, sways), startOfRowed(seed, row, nth + 1u, wide, sways), vec4f(rowedChance(seed, row, nth, 1u), rowedChance(seed, row, nth, 2u), rowedChance(seed, row, nth, 3u), rowedChance(seed, row, nth, 4u)));
}
`;
