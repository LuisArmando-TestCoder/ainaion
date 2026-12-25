/** @central The snow that falls where snow lies. Each layer fills a cube around the eye with flakes that hang in the world and wrap round at its sides, so walking through them never moves them. The cube is cut into cells that travel with the flakes, and only the cells that can show in a picture are drawn from it. A current says how far the wind and their own weight have carried the flakes of one place. A view through a portal looks into another place with another way down, so it has a current of its own, and whoever steps through keeps the one they were looking at. */
import { distanceBetween, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { coldnessAt } from './biome.ts';
import { warmedByMount } from './mount.ts';
import { BIOME, PLANET, TERRAIN } from './terrain-params.ts';
import { northOf, PREVAILING, WIND, WIND_CELL_FLOATS, type WindAnchor, windCellOf } from './wind-params.ts';

export interface FlakeLayer {
  readonly side: number;
  readonly flakesPerCell: number;
  readonly fallSpeed: number;
  readonly windShare: number;
}

export const SNOWFALL = {
  layers: [
    { side: 9, flakesPerCell: 7, fallSpeed: 0.75, windShare: 0.3 },
    { side: 20, flakesPerCell: 24, fallSpeed: 0.95, windShare: 0.38 },
    { side: 46, flakesPerCell: 56, fallSpeed: 1.15, windShare: 0.46 },
  ] satisfies readonly FlakeLayer[],
  cellsAcross: 6,
  farthestFlutter: 0.3,
  leastShare: 0.4,
  samePlaceMetres: 40,
  places: 3,
  highestEye: 90,
} as const;

const REACH = Math.max(...SNOWFALL.layers.map(({ side }) => side)) / 2;
const AROUND: readonly Vec3[] = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export interface SnowCurrent {
  readonly slot: number;
  readonly drifts: readonly Vec3[];
}

export interface Air {
  readonly wind: Float32Array;
  readonly windAnchor: WindAnchor;
  readonly windAloft: number;
}

export type GroundRadius = (direction: Vec3) => number;

export function snowfallOver(direction: Vec3, groundRadius: number, seed: number): number {
  const coldness = warmedByMount(coldnessAt(direction, groundRadius - PLANET.radius), direction, seed);
  return smoothstep(TERRAIN.snowLatitude, TERRAIN.snowLatitude + BIOME.snowBand, coldness);
}

export function seesSnowfall(eye: Vec3, radiusAt: GroundRadius, seed: number): boolean {
  const height = Math.sqrt(eye[0] ** 2 + eye[1] ** 2 + eye[2] ** 2) - PLANET.radius;
  if (height > PLANET.terrainCeiling + SNOWFALL.highestEye) return false;
  return AROUND.some((way) => {
    const direction = normalize([eye[0] + way[0] * REACH, eye[1] + way[1] * REACH, eye[2] + way[2] * REACH]);
    return snowfallOver(direction, radiusAt(direction), seed) > 0;
  });
}

export function windBlowingAt({ wind, windAnchor, windAloft }: Air, place: Vec3): Vec3 {
  const up = normalize(place);
  const [column, row] = windCellOf(windAnchor, up).map(Math.round) as [number, number];
  const isInside = column >= 0 && row >= 0 && column < WIND.cells && row < WIND.cells;
  if (!isInside) return scale(tangentPart(PREVAILING, up), windAloft);
  const at = (row * WIND.cells + column) * WIND_CELL_FLOATS;
  const [eastward, northward] = [wind[at]!, wind[at + 1]!];
  const north = northOf(windAnchor);
  return windAnchor.east.map((east, axis) => east * eastward + north[axis]! * northward) as unknown as Vec3;
}

const wrapped = (metres: number, side: number): number => metres - side * Math.floor(metres / side);

function carried(drift: Vec3, { side, fallSpeed, windShare }: FlakeLayer, wind: Vec3, up: Vec3, seconds: number): Vec3 {
  return drift.map((metres, axis) => wrapped(metres + (wind[axis]! * windShare - up[axis]! * fallSpeed) * seconds, side)) as unknown as Vec3;
}

export interface SnowCurrents {
  readonly at: (eye: Vec3, air: Air, seconds: number) => SnowCurrent;
}

interface KeptCurrent extends SnowCurrent {
  readonly eye: Vec3;
  readonly seconds: number;
}

export function createSnowCurrents(): SnowCurrents {
  let kept: readonly KeptCurrent[] = [];
  const freshAt = (eye: Vec3, seconds: number): KeptCurrent => {
    const slot = kept.length < SNOWFALL.places ? kept.length : kept.at(-1)!.slot;
    return { slot, eye, seconds, drifts: SNOWFALL.layers.map((): Vec3 => [0, 0, 0]) };
  };
  return {
    at: (eye, air, seconds) => {
      const before = kept.find((current) => distanceBetween(current.eye, eye) < SNOWFALL.samePlaceMetres) ?? freshAt(eye, seconds);
      const wind = windBlowingAt(air, eye);
      const passed = Math.max(0, seconds - before.seconds);
      const now = { slot: before.slot, eye, seconds, drifts: before.drifts.map((drift, layer) => carried(drift, SNOWFALL.layers[layer]!, wind, normalize(eye), passed)) };
      kept = [now, ...kept.filter(({ slot }) => slot !== now.slot)];
      return now;
    },
  };
}

export const FLAKE_CELLS = SNOWFALL.cellsAcross ** 3;
const HALF_DIAGONAL = Math.sqrt(3) / 2;

export function flakesInCell({ flakesPerCell }: FlakeLayer, detail: number): number {
  return Math.ceil(flakesPerCell * (SNOWFALL.leastShare + (1 - SNOWFALL.leastShare) * detail));
}

export type SeesBall = (centre: Vec3, radius: number) => boolean;

function placesAlong(start: number, side: number, half: number): readonly number[] {
  const middle = start - side * Math.round(start / side);
  return [middle - side, middle, middle + side].filter((place) => Math.abs(place) < side / 2 + half);
}

export function flakeCellsSeen({ side }: FlakeLayer, drift: Vec3, eye: Vec3, sees: SeesBall): readonly number[] {
  const { cellsAcross, farthestFlutter } = SNOWFALL;
  const cell = side / cellsAcross;
  const radius = cell * HALF_DIAGONAL + farthestFlutter;
  const shows = (away: Vec3): boolean => Math.sqrt(away[0] ** 2 + away[1] ** 2 + away[2] ** 2) - radius < side / 2 && sees([eye[0] + away[0], eye[1] + away[1], eye[2] + away[2]], radius);
  return Array.from({ length: FLAKE_CELLS }, (_, index) => index).filter((index) => {
    const steps = [index % cellsAcross, Math.floor(index / cellsAcross) % cellsAcross, Math.floor(index / cellsAcross ** 2)];
    const [xs, ys, zs] = steps.map((step, axis) => placesAlong((step + 0.5) * cell + drift[axis]! - eye[axis]!, side, cell / 2)) as [readonly number[], readonly number[], readonly number[]];
    return xs.some((x) => ys.some((y) => zs.some((z) => shows([x, y, z]))));
  });
}
