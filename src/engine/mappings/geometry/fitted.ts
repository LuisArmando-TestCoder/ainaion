/** @central Broken stones fitted to each other, as shapes: the very stones that the paint shows (mappings/textures/stone-fit.ts), each pushed out of its joint. A face is a rectangle counted in metres along its courses and up them. `fittedStones` finds the outline of every stone on it, held back from its neighbours by half a joint. `fittedFaces` lays it from the joint, which lies `deep` under the face, to a top that begins `arris` farther in, and cuts it off at the ends of the face, so two faces that lie side by side share their stones and no slit opens between them. `uncovered` is what is left of a face beside the walls that stand against it, since a stone nobody can see would still show through a joint. Where the relief is lost in a pixel nobody asks for it and the flat face stands in its place. */
import { stoneBend, stoneIn } from '../textures/stone-fit.ts';
import type { Flat } from './coursed.ts';

export interface Field {
  readonly along: readonly [number, number];
  readonly up: readonly [number, number];
}

export interface FittedWall extends Field {
  readonly size: readonly [long: number, tall: number];
  readonly joint: number;
  readonly dice: number;
}

export type Relieved = readonly [along: number, up: number, deep: number];

type Spot = readonly [number, number, ...number[]];

const BESIDE = [-1, 0, 1].flatMap((row) => [-1, 0, 1].map((column) => [column, row] as const)).filter(([column, row]) => column !== 0 || row !== 0);
const SETTLES = 9;
const ROOM = 1;

function cutBy<Kind extends Spot>(outline: readonly Kind[], within: (at: Kind) => number): readonly Kind[] {
  return outline.flatMap((at, nth) => {
    const before = outline[(nth + outline.length - 1) % outline.length]!;
    const [was, is] = [within(before), within(at)];
    const crossing = (): Kind => before.map((value, axis) => value + ((at[axis]! - value) * was) / (was - is)) as unknown as Kind;
    if (is >= 0) return was >= 0 ? [at] : [crossing(), at];
    return was >= 0 ? [crossing()] : [];
  });
}

function inCells({ size: [long, tall], joint, dice }: FittedWall, column: number, row: number): readonly Flat[] {
  const { middle } = stoneIn(column, row, dice);
  const wide = 2;
  const around: readonly Flat[] = [[-wide, -wide], [wide, -wide], [wide, wide], [-wide, wide]].map(([x, y]) => [middle[0] + x!, middle[1] + y!]);
  return BESIDE.reduce((outline, [aside, over]) => {
    const other = stoneIn(column + aside, row + over, dice).middle;
    const way: Flat = [middle[0] - other[0], middle[1] - other[1]];
    const [halfX, halfY] = [(middle[0] + other[0]) / 2, (middle[1] + other[1]) / 2];
    const held = (joint / 2) * Math.hypot(way[0] / long, way[1] / tall);
    return cutBy(outline, ([x, y]) => (x - halfX) * way[0] + (y - halfY) * way[1] - held);
  }, around);
}

function unbent([x, y]: Flat, [long, tall]: FittedWall['size']): Flat {
  let at: Flat = [x * long, y * tall];
  for (let time = 0; time < SETTLES; time++) {
    const bend = stoneBend(at);
    at = [(x - bend[0]) * long, (y - bend[1]) * tall];
  }
  return at;
}

export function fittedStones(wall: FittedWall): readonly (readonly Flat[])[] {
  const { along, up, size } = wall;
  const cells = ([low, high]: readonly [number, number], metres: number): readonly number[] => Array.from({ length: Math.ceil(high / metres) - Math.floor(low / metres) + 1 + 2 * ROOM }, (_, nth) => Math.floor(low / metres) - ROOM + nth);
  return cells(up, size[1]).flatMap((row) => cells(along, size[0]).map((column) => inCells(wall, column, row).map((at) => unbent(at, size))));
}

function drawnIn(outline: readonly Flat[], arris: number): readonly Relieved[] {
  const middle = [0, 1].map((axis) => outline.reduce((sum, at) => sum + at[axis]!, 0) / outline.length) as unknown as Flat;
  return outline.map(([x, y]) => {
    const [aside, over] = [x - middle[0], y - middle[1]];
    const share = 1 - Math.min(0.5, arris / Math.max(1e-6, Math.hypot(aside, over)));
    return [middle[0] + aside * share, middle[1] + over * share, 0];
  });
}

export function fittedFaces(wall: FittedWall, { deep, arris }: { readonly deep: number; readonly arris: number }, lay: (corners: readonly Relieved[]) => void): void {
  const { along, up } = wall;
  const ends = [([x]: Relieved) => x - along[0], ([x]: Relieved) => along[1] - x, ([, y]: Relieved) => y - up[0], ([, y]: Relieved) => up[1] - y];
  const layCut = (corners: readonly Relieved[]): void => {
    const kept = ends.reduce(cutBy, corners);
    if (kept.length > 2) lay(kept);
  };
  fittedStones(wall).forEach((outline) => {
    const foot = outline.map(([x, y]): Relieved => [x, y, deep]);
    const top = drawnIn(outline, arris);
    layCut(top);
    foot.forEach((at, nth) => {
      const after = (nth + 1) % foot.length;
      layCut([at, foot[after]!, top[after]!, top[nth]!]);
    });
  });
}

function besideOne({ along: [left, right], up: [low, high] }: Field, cover: Field): readonly Field[] {
  const [from, to] = [Math.max(left, cover.along[0]), Math.min(right, cover.along[1])];
  const [under, over] = [Math.max(low, cover.up[0]), Math.min(high, cover.up[1])];
  if (from >= to || under >= over) return [{ along: [left, right], up: [low, high] }];
  const parts: readonly Field[] = [{ along: [left, from], up: [low, high] }, { along: [to, right], up: [low, high] }, { along: [from, to], up: [low, under] }, { along: [from, to], up: [over, high] }];
  return parts.filter(({ along, up }) => along[1] > along[0] && up[1] > up[0]);
}

export const uncovered = (face: Field, covers: readonly Field[]): readonly Field[] => covers.reduce<readonly Field[]>((left, cover) => left.flatMap((field) => besideOne(field, cover)), [face]);
