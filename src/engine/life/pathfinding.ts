/** @central The one way every walking creature finds its path over a planet. The land is kept in chunks, each a flat sheet of cells over some tens of metres, and what stands in the way there, water, a cliff or a wall, is felt once and knows its own way round from then on (ways/). Before a path is handed out its ground is felt again: where that has changed, by a pit, a boat or a fallen tree, only that chunk is forgotten and learnt anew. */
import { add, anyPerpendicular, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { onSurface, type Surface } from './surface.ts';
import { beside, type Cell, type Cells, cellsBetween, createKnownGround, isSame, type KnownGround, type CellWay } from './ways/index.ts';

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

export const PATH_GRID = { cell: 0.8, half: 30, chunkMetres: 48, mostChunks: 12, edgeCells: 140, ashoreWithin: 5, changedBy: 0.08, relearns: 2 } as const;

interface Chunk {
  readonly cellAt: (point: Vec3) => Cell;
  readonly pointAt: (cell: Cell) => Vec3;
  readonly isDry: (cell: Cell) => boolean;
  readonly hasChanged: (cell: Cell) => boolean;
  readonly groundFor: (maxSlope: number) => KnownGround;
}

const cellKey = ({ i, j }: Cell): number => (i + PATH_GRID.edgeCells) * 2 * PATH_GRID.edgeCells + j + PATH_GRID.edgeCells;
const isInside = ({ i, j }: Cell): boolean => Math.max(Math.abs(i), Math.abs(j)) < PATH_GRID.edgeCells;

function learnChunk(terrain: Terrain, middle: Vec3, radius: number): Chunk {
  const { cell: size } = PATH_GRID;
  const east = anyPerpendicular(middle);
  const north = cross(middle, east);
  const heart = scale(middle, radius);
  const points = new Map<number, Vec3>();
  const grounds = new Map<number, KnownGround>();
  const spotOf = ({ i, j }: Cell): Vec3 => add(heart, add(scale(east, i * size), scale(north, j * size)));
  const pointAt = (cell: Cell): Vec3 => {
    const key = cellKey(cell);
    const known = points.get(key);
    if (known) return known;
    const point = onSurface(terrain, spotOf(cell));
    points.set(key, point);
    return point;
  };
  const isDry = (cell: Cell): boolean => Math.hypot(...pointAt(cell)) >= terrain.waterRadius - WADE_DEPTH;
  const steepness = (from: Cell, to: Cell): number => Math.abs(Math.hypot(...pointAt(from)) - Math.hypot(...pointAt(to))) / size;
  const cellsFor = (maxSlope: number): Cells => ({
    mayStep: (from, way) => {
      const to = beside(from, way);
      return isInside(to) && isDry(from) && isDry(to) && steepness(from, to) <= maxSlope;
    },
  });
  return {
    pointAt,
    isDry,
    cellAt: (point) => {
      const up = normalize(point);
      const spread = radius / dot(up, middle) / size;
      return { i: Math.round(dot(up, east) * spread), j: Math.round(dot(up, north) * spread) };
    },
    hasChanged: (cell) => distanceBetween(onSurface(terrain, spotOf(cell)), pointAt(cell)) > PATH_GRID.changedBy,
    groundFor: (maxSlope) => {
      const ground = grounds.get(maxSlope) ?? createKnownGround(cellsFor(maxSlope));
      grounds.set(maxSlope, ground);
      return ground;
    },
  };
}

interface Land {
  readonly chunkNear: (point: Vec3) => Chunk;
  readonly forget: (chunk: Chunk) => void;
}

function createLand(terrain: Terrain): Land {
  const chunks = new Map<string, Chunk>();
  return {
    chunkNear: (point) => {
      const radius = Math.max(1, Math.round(Math.hypot(...point) / PATH_GRID.chunkMetres)) * PATH_GRID.chunkMetres;
      const share = PATH_GRID.chunkMetres / radius;
      const corner = normalize(point).map((axis) => Math.round(axis / share)) as unknown as Vec3;
      const key = `${radius}:${corner.join()}`;
      const chunk = chunks.get(key) ?? learnChunk(terrain, normalize(corner), Math.hypot(...onSurface(terrain, corner)));
      chunks.delete(key);
      chunks.set(key, chunk);
      if (chunks.size > PATH_GRID.mostChunks) chunks.delete(chunks.keys().next().value!);
      return chunk;
    },
    forget: (gone) => {
      for (const [key, chunk] of [...chunks]) if (chunk === gone) chunks.delete(key);
    },
  };
}

const lands = new WeakMap<Terrain, Land>();

function landOf(terrain: Terrain): Land {
  const known = lands.get(terrain);
  if (known) return known;
  const land = createLand(terrain);
  lands.set(terrain, land);
  return land;
}

function ashore({ isDry }: Chunk, from: Cell): Cell {
  if (isDry(from)) return from;
  for (let away = 1; away <= PATH_GRID.ashoreWithin; away++) {
    for (let i = -away; i <= away; i++) {
      for (let j = -away; j <= away; j++) {
        const cell = { i: from.i + i, j: from.j + j };
        if (Math.max(Math.abs(i), Math.abs(j)) === away && isDry(cell)) return cell;
      }
    }
  }
  return from;
}

function within(from: Vec3, to: Vec3): { readonly goal: Vec3; readonly isWhole: boolean } {
  const most = PATH_GRID.half * PATH_GRID.cell;
  const metres = distanceBetween(from, to);
  return metres <= most ? { goal: to, isWhole: true } : { goal: add(from, scale(sub(to, from), most / metres)), isWhole: false };
}

function isOutdated({ hasChanged }: Chunk, { cells, touched }: CellWay): boolean {
  return touched.some(hasChanged) || cells.slice(1).some((to, index) => [...cellsBetween(cells[index]!, to)].some(hasChanged));
}

export function findPath(terrain: Terrain, { from, to, maxSlope }: PathRequest): Path {
  const land = landOf(terrain);
  const origin = onSurface(terrain, from);
  const { goal, isWhole } = within(origin, onSurface(terrain, to));
  const planned = (relearns: number): Path => {
    const chunk = land.chunkNear(origin);
    const start = chunk.cellAt(origin);
    const dry = ashore(chunk, start);
    const way = chunk.groundFor(maxSlope).wayOver(dry, chunk.cellAt(goal));
    const { cells, reaches } = way;
    if (relearns > 0 && isOutdated(chunk, way)) {
      land.forget(chunk);
      return planned(relearns - 1);
    }
    const turns = (isSame(start, dry) ? cells.slice(1) : cells).map(chunk.pointAt);
    if (!reaches) return { waypoints: [origin, ...turns], reaches: false };
    return { waypoints: [origin, ...turns.slice(0, -1), isWhole ? onSurface(terrain, to) : onSurface(terrain, goal)], reaches: isWhole };
  };
  return planned(PATH_GRID.relearns);
}
