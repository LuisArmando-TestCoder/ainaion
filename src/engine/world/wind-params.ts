import { add, cross, dot, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { gradientNoise3 } from './noise.ts';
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
  otherBall: 2,
  sameBall: 0.2,
} as const;

export const WIND_WAVES = {
  metres: 8,
  asideMetres: 21,
  metresPerSecond: 3.2,
  bows: 1.4,
  stills: 0.45,
  carries: 1.15,
} as const;

export const WIND_CELL_FLOATS = 2;
export const WIND_FLOATS = WIND.cells * WIND.cells * WIND_CELL_FLOATS;
export const WIND_MIDDLE = (WIND.cells - 1) / 2;
export const PREVAILING: Vec3 = normalize([TERRAIN.windX, TERRAIN.windY, TERRAIN.windZ]);

const TURN = 2 * Math.PI;

export function windWave(world: Vec3, seconds: number): number {
  const bow = Math.sin((dot(world, cross(PREVAILING, [0, 1, 0])) * TURN) / WIND_WAVES.asideMetres + seconds * 0.23);
  const rolled = dot(world, PREVAILING) - seconds * WIND_WAVES.metresPerSecond;
  return 0.5 + 0.5 * Math.sin((rolled * TURN) / WIND_WAVES.metres + WIND_WAVES.bows * bow);
}

export interface WindAnchor {
  readonly centre: Vec3;
  readonly east: Vec3;
  readonly radius: number;
}

export type Cell = readonly [x: number, y: number];

export function northOf(anchor: WindAnchor): Vec3 {
  return cross(anchor.centre, anchor.east);
}

export const cellsPerRadius = ({ radius }: WindAnchor): number => radius / WIND.cellMetres;

export function anchorAt(direction: Vec3, eastward: Vec3 = PREVAILING, radius: number = PLANET.radius): WindAnchor {
  const centre = normalize(direction);
  const flat = tangentPart(eastward, centre);
  const east = dot(flat, flat) > 1e-6 ? normalize(flat) : normalize(cross(centre, [centre[1], centre[2], centre[0]]));
  return { centre, east, radius };
}

export function windCellOf(anchor: WindAnchor, position: Vec3): Cell {
  const reach = cellsPerRadius(anchor) / Math.max(dot(position, anchor.centre), 1e-6);
  return [dot(position, anchor.east) * reach + WIND_MIDDLE, dot(position, northOf(anchor)) * reach + WIND_MIDDLE];
}

export function directionOfCell(anchor: WindAnchor, cell: Cell): Vec3 {
  const metres = 1 / cellsPerRadius(anchor);
  const east = scale(anchor.east, (cell[0] - WIND_MIDDLE) * metres);
  const north = scale(northOf(anchor), (cell[1] - WIND_MIDDLE) * metres);
  return normalize(add(anchor.centre, add(east, north)));
}

export function movedAnchor(anchor: WindAnchor, cellsEast: number, cellsNorth: number): WindAnchor {
  return anchorAt(directionOfCell(anchor, [WIND_MIDDLE + cellsEast, WIND_MIDDLE + cellsNorth]), anchor.east, anchor.radius);
}

export function windBend(speed: number): number {
  return speed / (speed + WIND.flatteningSpeed);
}

export const WIND_WEATHER = {
  swellSeconds: 16,
  rippleShare: 0.35,
  rippleQuicker: 2.7,
  noiseReach: 0.6,
  gustsAreSparse: 3,
  lullShare: 0.6,
} as const;

export function windStrength(seconds: number, seed: number): number {
  const along = seconds / WIND_WEATHER.swellSeconds;
  const noise = gradientNoise3(along, 0.5, 0.25, seed) + WIND_WEATHER.rippleShare * gradientNoise3(along * WIND_WEATHER.rippleQuicker, 3.5, 1.25, seed);
  const even = Math.min(1, Math.max(0, 0.5 + noise / (2 * WIND_WEATHER.noiseReach)));
  return even ** WIND_WEATHER.gustsAreSparse;
}

export function windSpeedAt(seconds: number, seed: number): number {
  const lull = WIND.breeze * WIND_WEATHER.lullShare;
  return lull + (WIND.gale - lull) * windStrength(seconds, seed);
}
