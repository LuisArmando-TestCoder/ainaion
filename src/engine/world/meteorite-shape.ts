/** @central How far the skin of a meteorite lies from its middle, whichever way one looks: the lumps, bites, stretch and tumble of gpu/shaders/meteorite.wgsl.ts, asked backwards. A rock is its radius times one function of a direction, so it needs no triangles, and a ship or a bolt meets it where it is drawn. */
import { cross, dot, length, normalize, scale, type Vec3, add } from '../math/vec3.ts';
import { chancesOf, type FarRock } from './far-rocks.ts';
import { alongAt, METEORITES } from './meteorites.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { FULL_TURN } from './turns.ts';

const STRAYS: Vec3 = [1e-3, 1e-3, 1e-3];

export function rockShape(way: Vec3, salt: number): number {
  const [x, y, z] = add(scale(way, 1.15), [salt * 91.7, salt * 37.1, salt * 53.3]);
  const lumps = gradientNoise3(x, y, z, 301) + 0.45 * gradientNoise3(x * 2.3, y * 2.3, z * 2.3, 302);
  const bitten = smoothstep(0.12, 0.42, gradientNoise3(x * 1.9 + 5, y * 1.9 + 5, z * 1.9 + 5, 303));
  return 1 + METEORITES.rough * lumps - 0.2 * bitten;
}

export const spun = (v: Vec3, axis: Vec3, angle: number): Vec3 =>
  add(add(scale(v, Math.cos(angle)), scale(cross(axis, v), Math.sin(angle))), scale(axis, dot(axis, v) * (1 - Math.cos(angle))));

export interface Tumbling {
  readonly salt: number;
  readonly stretch: Vec3;
  readonly axis: Vec3;
  readonly angle: number;
  readonly size: number;
}

export function tumblingAt({ number, radius, drifts, start }: FarRock, seconds: number): Tumbling {
  const [own, build] = [chancesOf(number, 311), chancesOf(number, 313)];
  const [slowest, quickest] = [METEORITES.tumbleSeconds[1], METEORITES.tumbleSeconds[0]];
  const { reachMetres } = METEORITES;
  return {
    salt: own[2],
    stretch: [1, 0.6 + 0.4 * build[1], 0.7 + 0.75 * build[2]],
    axis: normalize(add([build[3] - 0.5, build[2] - 0.5, build[1] - 0.5], STRAYS)),
    angle: (seconds * FULL_TURN) / (quickest + (slowest - quickest) * own[3]) + own[3] * 40,
    size: radius * (1 - smoothstep(reachMetres * 0.9, reachMetres, Math.abs(alongAt(drifts, start, seconds)))),
  };
}

export function rockReach(rock: FarRock, seconds: number, toward: Vec3): number {
  const { salt, stretch, axis, angle, size } = tumblingAt(rock, seconds);
  const [x, y, z] = spun(normalize(toward), axis, -angle);
  const unstretched: Vec3 = [x / stretch[0], y / stretch[1], z / stretch[2]];
  const long = length(unstretched);
  return (size * rockShape(scale(unstretched, 1 / long), salt)) / long;
}
