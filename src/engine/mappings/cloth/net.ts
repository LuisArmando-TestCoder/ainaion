/** @central A cut laid out as a net of points at one level of detail. Every level halves the steps of the one before, so each of its points is also a point of the finer net. Sewn edges share their points, and a seam stops at the point nearest to its end, so an opening stays as long as its net can tell. Along weft and warp run the threads, across the squares the slants, and three points in a row make a fold, over a seam too. A thread on a hem belongs to one row of squares only and is half as strong. */
import type { ClothCut, ClothMatter, Edge, PatternPlace } from './cloth.ts';
import { type FoldLine, type Folds, foldsFrom, type ThreadLine, type Threads, threadsFrom } from './pulling.ts';

export const CLOTH_NET = { levels: 3, halves: 1, apart: 3 } as const;

export interface PanelNet {
  readonly first: number;
  readonly columns: number;
  readonly rows: number;
}

export interface ClothNet {
  readonly points: number;
  readonly cell: number;
  readonly panels: readonly PanelNet[];
  readonly pointOf: Int32Array;
  readonly cornerOf: Int32Array;
  readonly places: readonly PatternPlace[];
  readonly triangles: Uint32Array;
  readonly shares: Float64Array;
  readonly threads: Threads;
  readonly slants: Threads;
  readonly folds: Folds;
}

const COARSEST = 2 ** (CLOTH_NET.levels - 1);
const stepsOf = (metres: number, cell: number): number => Math.max(1, Math.round(metres / cell / COARSEST)) * COARSEST;

function panelNets({ panels, cell }: ClothCut, level: number): readonly PanelNet[] {
  let first = 0;
  return panels.map(({ wide, tall }) => {
    const [columns, rows] = [stepsOf(wide, cell) / 2 ** level, stepsOf(tall, cell) / 2 ** level];
    const net = { first, columns, rows };
    first += (columns + 1) * (rows + 1);
    return net;
  });
}

export const cornerAt = ({ first, columns }: PanelNet, column: number, row: number): number => first + row * (columns + 1) + column;

function edgeCorners(net: PanelNet, edge: Edge): readonly number[] {
  const { columns, rows } = net;
  const along = (edge === 'left' || edge === 'right' ? rows : columns) + 1;
  const spots: Readonly<Record<Edge, (step: number) => number>> = {
    left: (step) => cornerAt(net, 0, step),
    right: (step) => cornerAt(net, columns, step),
    top: (step) => cornerAt(net, step, 0),
    bottom: (step) => cornerAt(net, step, rows),
  };
  return Array.from({ length: along }, (_, step) => spots[edge](step));
}

function sewnCorners(cut: ClothCut, nets: readonly PanelNet[], places: readonly PatternPlace[]): readonly (readonly [number, number])[] {
  const metresAlong = (corner: number, edge: Edge): number => (edge === 'left' || edge === 'right' ? places[corner]!.down : places[corner]!.across);
  return cut.seams.flatMap(({ from, to, long }) => {
    const { columns, rows } = nets[from.panel]!;
    const { wide, tall } = cut.panels[from.panel]!;
    const near = (from.edge === 'left' || from.edge === 'right' ? tall / rows : wide / columns) / 2;
    const others = edgeCorners(nets[to.panel]!, to.edge);
    return edgeCorners(nets[from.panel]!, from.edge).flatMap((corner): readonly (readonly [number, number])[] => {
      const along = metresAlong(corner, from.edge) - from.start;
      if (along < -near || along > long + near) return [];
      const partner = others.find((other) => Math.abs(metresAlong(other, to.edge) - to.start - along) <= near);
      return partner === undefined ? [] : [[corner, partner]];
    });
  });
}

function sharedPoints(corners: number, sewn: readonly (readonly [number, number])[]): Int32Array {
  const root = Int32Array.from({ length: corners }, (_, corner) => corner);
  const rootOf = (corner: number): number => (root[corner] === corner ? corner : rootOf(root[corner]!));
  for (const [one, other] of sewn) {
    const [a, b] = [rootOf(one), rootOf(other)];
    root[Math.max(a, b)] = Math.min(a, b);
  }
  const numbered = new Int32Array(corners);
  let points = 0;
  for (let corner = 0; corner < corners; corner++) numbered[corner] = rootOf(corner) === corner ? points++ : numbered[rootOf(corner)]!;
  return numbered;
}

function trianglesOf(nets: readonly PanelNet[]): Uint32Array {
  return Uint32Array.from(nets.flatMap((net) => Array.from({ length: net.rows * net.columns }, (_, square) => {
    const [column, row] = [square % net.columns, Math.floor(square / net.columns)];
    const [a, b, c, d] = [cornerAt(net, column, row), cornerAt(net, column + 1, row), cornerAt(net, column, row + 1), cornerAt(net, column + 1, row + 1)];
    return (column + row) % 2 === 0 ? [a, c, b, b, c, d] : [a, c, d, a, d, b];
  }).flat()));
}

export function layNet(cut: ClothCut, { weighs, stretch, compression, shear, droops }: ClothMatter, pull: number, level: number): ClothNet {
  const nets = panelNets(cut, level);
  const places = nets.flatMap(({ columns, rows }, panel): readonly PatternPlace[] => Array.from({ length: (columns + 1) * (rows + 1) }, (_, corner) => ({ panel, across: ((corner % (columns + 1)) / columns) * cut.panels[panel]!.wide, down: (Math.floor(corner / (columns + 1)) / rows) * cut.panels[panel]!.tall })));
  const sewn = sewnCorners(cut, nets, places);
  const pointOf = sharedPoints(places.length, sewn);
  const points = Math.max(...pointOf) + 1;
  const cornerOf = new Int32Array(points);
  for (let corner = places.length - 1; corner >= 0; corner--) cornerOf[pointOf[corner]!] = corner;
  const shares = new Float64Array(points);
  const [threads, slants, folds]: [ThreadLine[], ThreadLine[], FoldLine[]] = [[], [], []];
  const bends = pull * droops ** 3;
  const beyondHem = new Map<number, { readonly inner: number; readonly long: number; readonly corner: number }[]>();

  nets.forEach((net, panel) => {
    const { columns, rows } = net;
    const [wide, tall] = [cut.panels[panel]!.wide / columns, cut.panels[panel]!.tall / rows];
    const kilograms = weighs * wide * tall;
    const aslant = Math.hypot(wide, tall);
    const point = (column: number, row: number): number => pointOf[cornerAt(net, column, row)]!;
    const join = (from: number, to: number, long: number, across: number, strong: number): void => {
      threads.push([from, to, long, (kilograms * long) / (stretch * across * strong), (kilograms * long) / (compression * across * strong)]);
    };
    const hem = (column: number, row: number, innerColumn: number, innerRow: number, long: number): void => {
      const at = point(column, row);
      beyondHem.set(at, [...(beyondHem.get(at) ?? []), { inner: point(innerColumn, innerRow), long, corner: cornerAt(net, column, row) }]);
    };
    for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
      const [besideHem, underHem] = [row === 0 || row === rows ? 0.5 : 1, column === 0 || column === columns ? 0.5 : 1];
      const here = point(column, row);
      shares[here]! += besideHem * underHem;
      if (column < columns) join(here, point(column + 1, row), wide, tall, besideHem);
      if (row < rows) join(here, point(column, row + 1), tall, wide, underHem);
      if (column < columns && row < rows) {
        slants.push([here, point(column + 1, row + 1), aslant, kilograms / shear, kilograms / shear]);
        slants.push([point(column + 1, row), point(column, row + 1), aslant, kilograms / shear, kilograms / shear]);
      }
      if (column > 0 && column < columns) folds.push([point(column - 1, row), here, point(column + 1, row), wide ** 4 / (bends * besideHem)]);
      if (row > 0 && row < rows) folds.push([point(column, row - 1), here, point(column, row + 1), tall ** 4 / (bends * underHem)]);
    }
    for (let row = 0; row <= rows; row++) {
      hem(0, row, 1, row, wide);
      hem(columns, row, columns - 1, row, wide);
    }
    for (let column = 0; column <= columns; column++) {
      hem(column, 0, column, 1, tall);
      hem(column, rows, column, rows - 1, tall);
    }
  });
  const isSewn = new Set(sewn.map(([corner]) => pointOf[corner]!));
  const overSeam = (point: number): readonly FoldLine[] => {
    const ends = beyondHem.get(point)!;
    return ends.flatMap((one, index) => ends.slice(index + 1).filter((other) => other.corner !== one.corner && other.long === one.long).map((other): FoldLine => [one.inner, point, other.inner, one.long ** 4 / bends]));
  };
  for (const point of isSewn) folds.push(...overSeam(point));

  return { points, cell: Math.min(...nets.map(({ columns }, panel) => cut.panels[panel]!.wide / columns)), panels: nets, pointOf, cornerOf, places, triangles: trianglesOf(nets), shares, threads: threadsFrom(threads), slants: threadsFrom(slants), folds: foldsFrom(folds) };
}
