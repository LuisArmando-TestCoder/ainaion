/** @central Sods are how any surface takes the grass of the meadows. A triangle is cut along one lattice into squares of turf, SODS.metres wide, and every square that lies over it becomes a sod: where it lies, how the ground leans there, how tall and how thick its grass stands, and how light it is. The lattice is the same for every triangle, so a lawn closes across every seam of its mesh. Sods know no place: whoever has ground says with `growthAt` where it bears grass, and the meadow's own shader (sods.wgsl.ts) sows its blades, strands and clumps on them. `laySods` packs them for the graphics card in runs that lie close together, so only those round a being are sown. A share of the sods in every plot also bears a flower; those come first in their plot, lowest `flowerRank` first. */
import { add, cross, distanceBetween, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { hash3 } from '../../world/noise.ts';
import { ROOTED } from '../../world/rooted.ts';

export const SODS = { metres: 0.32, bytes: 32, run: 64, block: 8, plot: 24, seed: 41, storey: 0.125 } as const;

export type Triangle = readonly [Vec3, Vec3, Vec3];

export interface Growth {
  readonly tall: number;
  readonly grows: number;
  readonly light: number;
}

export type GrowthAt = (spot: Vec3, shares: Vec3) => Growth | undefined;

export interface Sod extends Growth {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly seed: number;
}

export interface SodRun {
  readonly first: number;
  readonly count: number;
  readonly centre: Vec3;
  readonly radius: number;
}

export interface SodPlot extends SodRun {
  readonly flowers: number;
}

export interface LaidSods {
  readonly rows: ArrayBuffer;
  readonly runs: readonly SodRun[];
  readonly plots: readonly SodPlot[];
}

const cellOf = (metres: number, cells = 1): number => Math.floor(metres / (SODS.metres * cells));
const middleOf = (cell: number): number => (cell + 0.5) * SODS.metres;

function upwardNormal([a, b, c]: Triangle): Vec3 {
  const normal = normalize(cross(sub(b, a), sub(c, a)));
  return normal[1] < 0 ? scale(normal, -1) : normal;
}

export function* sodsOver(triangle: Triangle, growthAt: GrowthAt): Generator<Sod> {
  const [a, b, c] = triangle;
  const [ux, uz, vx, vz] = [b[0] - a[0], b[2] - a[2], c[0] - a[0], c[2] - a[2]];
  const flat = ux * vz - uz * vx;
  if (flat === 0) return;
  const normal = upwardNormal(triangle);
  const [left, right] = [cellOf(Math.min(a[0], b[0], c[0])), cellOf(Math.max(a[0], b[0], c[0]))];
  const [near, far] = [cellOf(Math.min(a[2], b[2], c[2])), cellOf(Math.max(a[2], b[2], c[2]))];
  for (let i = left; i <= right; i++) for (let k = near; k <= far; k++) {
    const [px, pz] = [middleOf(i) - a[0], middleOf(k) - a[2]];
    const [v, w] = [(px * vz - pz * vx) / flat, (ux * pz - uz * px) / flat];
    if (v < 0 || w < 0 || v + w > 1) continue;
    const shares: Vec3 = [1 - v - w, v, w];
    const at: Vec3 = [middleOf(i), a[1] * shares[0] + b[1] * v + c[1] * w, middleOf(k)];
    const growth = growthAt(at, shares);
    if (!growth || growth.grows <= 0) continue;
    const own = hash3(i, Math.floor(at[1] / SODS.storey), k, SODS.seed);
    yield { ...growth, at, normal, seed: ((own & ~1) | ((i + k) & 1)) >>> 0 };
  }
}

export const flowerRank = (seed: number): number => (seed >>> 16) / 65536;

export const bladeFoot = ({ at, normal }: Pick<Sod, 'at' | 'normal'>, [x, z]: readonly [number, number]): Vec3 =>
  add(at, [x, -(normal[0] * x + normal[2] * z) / normal[1] - ROOTED.sinks - ROOTED.rounds * Math.hypot(x, z), z]);

function gathered<Item>(items: readonly Item[], keyOf: (item: Item) => string): readonly (readonly Item[])[] {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.values()];
}

const inSquares = (cells: number) => ({ at: [x, , z] }: Sod): string => `${cellOf(x, cells)} ${cellOf(z, cells)}`;

function cutInRuns(sods: readonly Sod[]): readonly (readonly Sod[])[] {
  return Array.from({ length: Math.ceil(sods.length / SODS.run) }, (_, index) => sods.slice(index * SODS.run, (index + 1) * SODS.run));
}

function ballRound(sods: readonly Sod[]): Pick<SodRun, 'centre' | 'radius'> {
  const spans = [0, 1, 2].map((axis) => {
    const [least, most] = sods.reduce(([low, high], { at }) => [Math.min(low, at[axis]!), Math.max(high, at[axis]!)], [Infinity, -Infinity]);
    return (least! + most!) / 2;
  });
  const centre: Vec3 = [spans[0]!, spans[1]!, spans[2]!];
  return { centre, radius: SODS.metres + sods.reduce((most, { at }) => Math.max(most, distanceBetween(at, centre)), 0) };
}

const snorm = (value: number): number => Math.round(Math.max(-1, Math.min(1, value)) * 32767) & 0xffff;
const leanOf = ([x, , z]: Vec3): number => (snorm(x) | (snorm(z) << 16)) >>> 0;

export function laySods(sods: readonly Sod[], flowerShare: number): LaidSods {
  const rows = new ArrayBuffer(sods.length * SODS.bytes);
  const [metres, bits] = [new Float32Array(rows), new Uint32Array(rows)];
  const [runs, plots]: [SodRun[], SodPlot[]] = [[], []];
  let first = 0;
  const lay = (run: readonly Sod[]): void => {
    runs.push({ first, count: run.length, ...ballRound(run) });
    for (const { at, normal, tall, grows, light, seed } of run) {
      const word = (first * SODS.bytes) / 4;
      metres.set([...at, tall], word);
      bits[word + 4] = leanOf(normal);
      metres.set([grows, light], word + 5);
      bits[word + 7] = seed;
      first++;
    }
  };
  for (const plot of gathered(sods, inSquares(SODS.plot))) {
    const isFlowering = ({ seed }: Sod): boolean => flowerRank(seed) < flowerShare;
    const flowering = plot.filter(isFlowering).sort((one, other) => flowerRank(one.seed) - flowerRank(other.seed));
    const plain = gathered(plot.filter((sod) => !isFlowering(sod)), inSquares(SODS.block)).flatMap((block) => cutInRuns([...block].sort((one, other) => one.at[1] - other.at[1])));
    plots.push({ first, count: plot.length, flowers: flowering.length, ...ballRound(plot) });
    [...cutInRuns(flowering), ...plain].forEach(lay);
  }
  return { rows, runs, plots };
}
