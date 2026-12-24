import { dot, normalize, tangentPart, type Vec3 } from '../math/vec3.ts';
import { sandDirection } from './sand-bed.ts';
import { SAND } from './sand-params.ts';
import { FOOTPRINT, TERRAIN } from './terrain-params.ts';

export interface SandWeather {
  readonly keep: number;
  readonly wind: readonly [number, number];
  readonly spread: number;
  readonly drift: number;
}

export const CALM: SandWeather = { keep: 1, wind: [0, 0], spread: 0, drift: 0 };

const WIND: Vec3 = [TERRAIN.windX, TERRAIN.windY, TERRAIN.windZ];
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function weatherTicks(elapsedSeconds: number): number {
  return Math.floor(Math.max(elapsedSeconds, 0) / SAND.weatherSeconds);
}

export function windAcrossBed(face: number, centre: readonly [number, number]): readonly [number, number] {
  const here = sandDirection({ face, x: centre[0] + 0.5, y: centre[1] + 0.5 });
  const along = (dx: number, dy: number): Vec3 => normalize(tangentPart(sandDirection({ face, x: centre[0] + 0.5 + dx, y: centre[1] + 0.5 + dy }), here));
  const wind = normalize(tangentPart(WIND, here));
  const [x, y] = [dot(wind, along(1, 0)), dot(wind, along(0, 1))];
  const size = Math.hypot(x, y) || 1;
  return [x / size, y / size];
}

export function weatherFor(ticks: number, wind: readonly [number, number], creep: number, blows = 1): SandWeather {
  if (ticks <= 0) return CALM;
  const blown = blows * Math.min(ticks * creep, SAND.weatherBurst);
  return {
    keep: Math.exp(-(blows * ticks * SAND.weatherSeconds) / FOOTPRINT.fillSeconds),
    wind,
    spread: blown * SAND.windSpread,
    drift: blown * SAND.windDrift,
  };
}

export function blownChange(weather: SandWeather, height: number, beside: readonly number[]): number {
  return SIDES.reduce((change, [dx, dy], side) => {
    const neighbour = beside[side]!;
    const facing = weather.wind[0] * dx + weather.wind[1] * dy;
    const spread = weather.spread * (SAND.windAcross + facing * facing) * (neighbour - height);
    const carried = weather.drift * facing;
    const drift = carried > 0 ? -carried * height : -carried * neighbour;
    return change + spread + drift;
  }, 0);
}

export function blow(heights: Float32Array, size: number, weather: SandWeather): Float32Array {
  const at = (x: number, y: number): number => heights[((y + size) % size) * size + ((x + size) % size)]!;
  return heights.map((height, index) => {
    const x = index % size;
    const y = Math.floor(index / size);
    return height + blownChange(weather, height, SIDES.map(([dx, dy]) => at(x + dx, y + dy)));
  });
}
