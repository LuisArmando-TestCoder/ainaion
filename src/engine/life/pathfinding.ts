import { createMinHeap } from '../math/min-heap.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { onSurface, type Surface } from './surface.ts';

export const WADE_DEPTH = 0.1;

export interface Terrain extends Surface {
  readonly waterRadius: number;
}

export interface PathRequest {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly maxSlope: number;
}

export interface Path {
  readonly waypoints: readonly Vec3[];
  readonly reaches: boolean;
}

export const PATH_GRID = { cell: 0.8, half: 30, slopeCost: 2, mostExpanded: 700 };

interface Cell {
  readonly i: number;
  readonly j: number;
}

const NEIGHBOURS: readonly Cell[] = [-1, 0, 1].flatMap((i) => [-1, 0, 1].filter((j) => i !== 0 || j !== 0).map((j) => ({ i, j })));

function keyOf(cell: Cell): number {
  const side = 2 * PATH_GRID.half + 1;
  return (cell.i + PATH_GRID.half) * side + cell.j + PATH_GRID.half;
}

function inGrid(cell: Cell): boolean {
  return Math.abs(cell.i) <= PATH_GRID.half && Math.abs(cell.j) <= PATH_GRID.half;
}

function tangentFrame(origin: Vec3, toward: Vec3): readonly [Vec3, Vec3] {
  const up = normalize(origin);
  const along = tangentPart(sub(toward, origin), up);
  const first = Math.hypot(...along) > 1e-9 ? normalize(along) : anyPerpendicular(up);
  return [first, normalize(cross(up, first))];
}

export function findPath(terrain: Terrain, request: PathRequest): Path {
  const origin = onSurface(terrain, request.from);
  const [east, north] = tangentFrame(origin, request.to);
  const points = new Map<number, Vec3>();
  const pointAt = (cell: Cell): Vec3 => {
    const key = keyOf(cell);
    const cached = points.get(key);
    if (cached) return cached;
    const point = onSurface(terrain, add(origin, add(scale(east, cell.i * PATH_GRID.cell), scale(north, cell.j * PATH_GRID.cell))));
    points.set(key, point);
    return point;
  };
  const dry = (cell: Cell): boolean => Math.hypot(...pointAt(cell)) >= terrain.waterRadius - WADE_DEPTH;
  const offset = sub(request.to, origin);
  const clamp = (value: number): number => Math.max(-PATH_GRID.half, Math.min(PATH_GRID.half, Math.round(value / PATH_GRID.cell)));
  const goal: Cell = { i: clamp(dot(offset, east)), j: clamp(dot(offset, north)) };
  const start: Cell = { i: 0, j: 0 };
  const estimate = (cell: Cell): number => Math.hypot(cell.i - goal.i, cell.j - goal.j) * PATH_GRID.cell;

  const cost = new Map<number, number>([[keyOf(start), 0]]);
  const cameFrom = new Map<number, Cell>();
  const open = createMinHeap<Cell>();
  open.push(start, estimate(start));
  let closest = start;
  let expanded = 0;
  for (let cell = open.pop(); cell && expanded < PATH_GRID.mostExpanded; cell = open.pop(), expanded++) {
    if (estimate(cell) < estimate(closest)) closest = cell;
    if (cell.i === goal.i && cell.j === goal.j) break;
    const here = pointAt(cell);
    const spent = cost.get(keyOf(cell))!;
    const slopeTo = (next: Cell): number => {
      const there = pointAt(next);
      const run = distanceBetween(tangentPart(there, normalize(here)), tangentPart(here, normalize(here)));
      return Math.abs(Math.hypot(...there) - Math.hypot(...here)) / Math.max(run, 1e-6);
    };
    const walkable = (next: Cell): boolean => inGrid(next) && dry(next) && slopeTo(next) <= request.maxSlope;
    NEIGHBOURS.filter((step) => step.i === 0 || step.j === 0 || (walkable({ i: cell.i + step.i, j: cell.j }) && walkable({ i: cell.i, j: cell.j + step.j })))
      .map((step) => ({ i: cell.i + step.i, j: cell.j + step.j }))
      .filter(walkable)
      .forEach((next) => {
        const there = pointAt(next);
        const total = spent + distanceBetween(here, there) * (1 + PATH_GRID.slopeCost * slopeTo(next));
        if (total >= (cost.get(keyOf(next)) ?? Infinity)) return;
        cost.set(keyOf(next), total);
        cameFrom.set(keyOf(next), cell);
        open.push(next, total + estimate(next));
      });
  }
  const cells: Cell[] = [];
  for (let cell: Cell | undefined = closest; cell; cell = cameFrom.get(keyOf(cell))) cells.unshift(cell);
  const reaches = closest.i === goal.i && closest.j === goal.j && distanceBetween(pointAt(goal), request.to) <= PATH_GRID.cell;
  const waypoints = straightened(cells).map(pointAt);
  return { waypoints: reaches ? [...waypoints.slice(0, -1), onSurface(terrain, request.to)] : waypoints, reaches };
}

function straightened(cells: readonly Cell[]): Cell[] {
  return cells.filter((cell, index) => {
    if (index === 0 || index === cells.length - 1) return true;
    const before = cells[index - 1];
    const after = cells[index + 1];
    return cell.i - before.i !== after.i - cell.i || cell.j - before.j !== after.j - cell.j;
  });
}
