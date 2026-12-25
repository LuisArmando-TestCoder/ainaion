/** @central Every triangle the great temple is built of, in hall space, and how far a point is from the nearest one. The front walls are drawn whole and the shader leaves out their openings, so here they are laid anew around the main door. */
import { add, cross, dot, length, scale, sub, type Vec3 } from '../../src/engine/math/index.ts';
import type { GiantSkin } from '../../src/engine/mesh/giant-statue.ts';
import { courtMasses, courtTrim } from '../../src/engine/mesh/temple-courts.ts';
import { hallWork } from '../../src/engine/mesh/temple-hall.ts';
import { mossCushions } from '../../src/engine/mesh/temple-moss.ts';
import { shellTrim, templeShell } from '../../src/engine/mesh/temple-shell.ts';
import { finished, WORK_VERTEX_FLOATS } from '../../src/engine/mesh/work-shapes.ts';
import { drapeCloth } from '../../src/engine/physics/index.ts';
import { cuts, inShrine, SHRINE, type Temple } from '../../src/engine/world/index.ts';

type Triangle = readonly [Vec3, Vec3, Vec3];

const CELL = 1;

function trianglesOf(data: Float32Array, placed: (at: Vec3) => Vec3): readonly Triangle[] {
  const corner = (index: number): Vec3 => placed([data[index * WORK_VERTEX_FLOATS]!, data[index * WORK_VERTEX_FLOATS + 1]!, data[index * WORK_VERTEX_FLOATS + 2]!]);
  return Array.from({ length: data.length / (3 * WORK_VERTEX_FLOATS) }, (_, index) => [corner(index * 3), corner(index * 3 + 1), corner(index * 3 + 2)] as const);
}

const { hall, door } = SHRINE;
const frontWalls = [hall.front, hall.front + hall.wall];
const isWholeFrontWall = (triangle: Triangle): boolean => frontWalls.some((front) => triangle.every((corner) => Math.abs(corner[0] - front) < 1e-3)) && Math.max(...triangle.map((corner) => corner[2])) > hall.side - 0.1 && Math.min(...triangle.map((corner) => corner[2])) < 0.1 - hall.side;

const wallsAroundDoor: readonly Triangle[] = frontWalls.flatMap((front) =>
  ([[-hall.side, -door.side, 0, hall.tall], [door.side, hall.side, 0, hall.tall], [-door.side, door.side, door.tall, hall.tall]] as const).flatMap(([left, right, low, high]): readonly Triangle[] => [
    [[front, low, left], [front, low, right], [front, high, right]],
    [[front, low, left], [front, high, right], [front, high, left]],
  ]),
);

export function templeTriangles(temple: Temple, giant: GiantSkin): readonly Triangle[] {
  const inside = hallWork(giant, cuts.map(drapeCloth));
  inside.chores.forEach((chore) => chore());
  const moss = { data: [] };
  mossCushions(moss, temple);
  const fromCourt = ([x, y, z]: Vec3): Vec3 => inShrine(temple.shrine, add(temple.foot, add(scale(temple.ahead, x), add(scale(temple.up, y), scale(temple.aside, z)))));
  return [
    ...wallsAroundDoor,
    ...[inside.finished(), templeShell(), shellTrim()].flatMap((data) => trianglesOf(data, (at) => at)).filter((triangle) => !isWholeFrontWall(triangle)),
    ...[courtMasses(temple), courtTrim(temple), finished(moss)].flatMap((data) => trianglesOf(data, fromCourt)),
  ];
}

function nearestOnEdge(point: Vec3, from: Vec3, to: Vec3): number {
  const edge = sub(to, from);
  const share = Math.max(0, Math.min(1, dot(sub(point, from), edge) / Math.max(dot(edge, edge), 1e-12)));
  return length(sub(point, add(from, scale(edge, share))));
}

function metresToTriangle(point: Vec3, [a, b, c]: Triangle): number {
  const normal = cross(sub(b, a), sub(c, a));
  const size = length(normal);
  const isOver = size > 1e-9 && [[a, b], [b, c], [c, a]].every(([from, to]) => dot(cross(sub(to!, from!), sub(point, from!)), normal) >= 0);
  if (isOver) return Math.abs(dot(sub(point, a), normal)) / size;
  return Math.min(nearestOnEdge(point, a, b), nearestOnEdge(point, b, c), nearestOnEdge(point, c, a));
}

export function stonesNear(triangles: readonly Triangle[], within: number): (point: Vec3) => number {
  const cells = new Map<string, Triangle[]>();
  const cellOf = (value: number): number => Math.floor(value / CELL);
  for (const triangle of triangles) {
    const [low, high] = [Math.min, Math.max].map((pick, isHigh) => [0, 1, 2].map((axis) => cellOf(pick(...triangle.map((corner) => corner[axis]!)) + (isHigh ? within : -within)))) as [number[], number[]];
    for (let x = low[0]!; x <= high[0]!; x++) for (let y = low[1]!; y <= high[1]!; y++) for (let z = low[2]!; z <= high[2]!; z++) {
      const name = `${x} ${y} ${z}`;
      const cell = cells.get(name);
      if (cell) cell.push(triangle);
      else cells.set(name, [triangle]);
    }
  }
  return (point) => (cells.get(point.map(cellOf).join(' ')) ?? []).reduce((nearest, triangle) => Math.min(nearest, metresToTriangle(point, triangle)), within);
}
