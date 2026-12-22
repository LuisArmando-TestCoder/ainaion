import { add, cross, dot, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const WIND = {
  cells: 64,
  cellMetres: 2,
  breeze: 4,
  gale: 17,
  rampSeconds: 3,
  mixing: 0.3,
  layerDepth: 30,
  postCells: 4,
  steepestGrade: 1,
  gustSource: 0.16,
  gustMetres: 46,
  gustDrift: 0.8,
  gustSlices: 6,
  stepEvery: 3,
  relaxations: 8,
  wakeMetres: 3,
  wakeShare: 0.7,
  wakeFullSpeed: 4,
  wakeRate: 1.2,
  fastest: 45,
  flatteningSpeed: 14,
} as const;

export const WIND_CELL_FLOATS = 2;
export const WIND_FLOATS = WIND.cells * WIND.cells * WIND_CELL_FLOATS;
export const WIND_MIDDLE = (WIND.cells - 1) / 2;
export const PREVAILING: Vec3 = normalize([TERRAIN.windX, TERRAIN.windY, TERRAIN.windZ]);

export interface WindAnchor {
  readonly centre: Vec3;
  readonly east: Vec3;
}

export type Cell = readonly [x: number, y: number];

export function northOf(anchor: WindAnchor): Vec3 {
  return cross(anchor.centre, anchor.east);
}

export function anchorAt(direction: Vec3, eastward: Vec3 = PREVAILING): WindAnchor {
  const centre = normalize(direction);
  const flat = tangentPart(eastward, centre);
  const east = dot(flat, flat) > 1e-6 ? normalize(flat) : normalize(cross(centre, [centre[1], centre[2], centre[0]]));
  return { centre, east };
}

export function windCellOf(anchor: WindAnchor, position: Vec3): Cell {
  const reach = PLANET.radius / WIND.cellMetres / Math.max(dot(position, anchor.centre), 1e-6);
  return [dot(position, anchor.east) * reach + WIND_MIDDLE, dot(position, northOf(anchor)) * reach + WIND_MIDDLE];
}

export function directionOfCell(anchor: WindAnchor, cell: Cell): Vec3 {
  const metres = WIND.cellMetres / PLANET.radius;
  const east = scale(anchor.east, (cell[0] - WIND_MIDDLE) * metres);
  const north = scale(northOf(anchor), (cell[1] - WIND_MIDDLE) * metres);
  return normalize(add(anchor.centre, add(east, north)));
}

export function movedAnchor(anchor: WindAnchor, cellsEast: number, cellsNorth: number): WindAnchor {
  return anchorAt(directionOfCell(anchor, [WIND_MIDDLE + cellsEast, WIND_MIDDLE + cellsNorth]), anchor.east);
}

export function windBend(speed: number): number {
  return speed / (speed + WIND.flatteningSpeed);
}
