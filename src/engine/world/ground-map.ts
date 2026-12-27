/** @central A picture of the whole planet's ground that says, for every spot, how far away the nearest path is and how far the nearest structure. Paved ground counts as path, so nothing grows through its stones. Distances are whole up to GROUND_MAP.reach metres and stop there. Grass, flowers, pillars, trees and the ground's own colour all read this one picture, so they agree on where a path runs. */
import { hurried, type Patient } from '../math/patience.ts';
import { add, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { dominantFace, FACES, unwarp } from './cube-sphere.ts';
import { projectOntoFace } from './grass-field.ts';
import type { Path } from './paths.ts';
import { PLANET } from './terrain-params.ts';

export const GROUND_MAP = { side: 1024, reach: 4, channels: 2, trailStride: 4 } as const;

export interface Disc {
  readonly up: Vec3;
  readonly radius: number;
}

export interface GroundMap {
  readonly texels: Uint8Array<ArrayBuffer>;
  readonly pathMetres: (direction: Vec3) => number;
}

const { side, reach, channels, trailStride } = GROUND_MAP;
const FARTHEST = 255;
const TEXEL_METRES = ((Math.PI / 2) * PLANET.radius) / side;
const SQUEEZED = 1.5;
const slants = Float64Array.from({ length: side }, (_, texel) => Math.tan((((texel + 0.5) / side) * 2 - 1) * (Math.PI / 4)));

const distanceOver = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);

type Metres = (x: number, y: number, z: number) => number;

const texelAt = (coordinate: number): number => Math.min(side - 1, Math.max(0, Math.floor((coordinate * 0.5 + 0.5) * side)));

export type TrailSide = (up: Vec3) => number;

export const createGroundMap = (paths: readonly Path[], structures: readonly Disc[], paved: readonly Disc[] = [], trailSide?: TrailSide): GroundMap => hurried(createGroundMapPatiently(paths, structures, paved, trailSide));

function* stampTrails(texels: Uint8Array<ArrayBuffer>, trailSide: TrailSide): Patient<void> {
  const knots = side / trailStride + 1;
  const slantOf = (knot: number): number => Math.tan(((knot / (knots - 1)) * 2 - 1) * (Math.PI / 4));
  for (const [face, { normal, right, down }] of FACES.entries()) {
    const sides = new Float32Array(knots * knots);
    for (let row = 0; row < knots; row++) {
      for (let column = 0; column < knots; column++) sides[row * knots + column] = trailSide(normalize(add(normal, add(scale(right, slantOf(column)), scale(down, slantOf(row))))));
      if (row % trailStride === 0) yield;
    }
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const [across, along] = [(x + 0.5) / trailStride, (y + 0.5) / trailStride];
      const [column, row] = [Math.floor(across), Math.floor(along)];
      const [u, v] = [across - column, along - row];
      const at = row * knots + column;
      const metres = Math.abs((sides[at]! * (1 - u) + sides[at + 1]! * u) * (1 - v) + (sides[at + knots]! * (1 - u) + sides[at + knots + 1]! * u) * v);
      if (metres >= reach) continue;
      const texel = ((face * side + y) * side + x) * channels;
      texels[texel] = Math.min(texels[texel]!, Math.round((metres / reach) * FARTHEST));
    }
    yield;
  }
}

export function* createGroundMapPatiently(paths: readonly Path[], structures: readonly Disc[], paved: readonly Disc[] = [], trailSide?: TrailSide): Patient<GroundMap> {
  const texels = new Uint8Array(6 * side * side * channels).fill(FARTHEST);
  const stamp = (channel: number, middle: Vec3, metres: number, awayFrom: Metres): void => {
    const span = Math.ceil((metres / TEXEL_METRES) * SQUEEZED) + 1;
    const margin = (span / side) * 2;
    for (let face = 0; face < 6; face++) {
      const place = projectOntoFace(face, middle);
      if (!place || Math.abs(place.s) > 1 + margin || Math.abs(place.t) > 1 + margin) continue;
      const { normal, right, down } = FACES[face]!;
      const [column, row] = [Math.floor((place.s * 0.5 + 0.5) * side), Math.floor((place.t * 0.5 + 0.5) * side)];
      for (let y = Math.max(0, row - span); y <= Math.min(side - 1, row + span); y++) {
        const slantDown = slants[y]!;
        for (let x = Math.max(0, column - span); x <= Math.min(side - 1, column + span); x++) {
          const slant = slants[x]!;
          const shorter = 1 / Math.sqrt(1 + slant * slant + slantDown * slantDown);
          const away = Math.max(0, awayFrom((normal[0] + right[0] * slant + down[0] * slantDown) * shorter, (normal[1] + right[1] * slant + down[1] * slantDown) * shorter, (normal[2] + right[2] * slant + down[2] * slantDown) * shorter));
          if (away >= reach) continue;
          const at = ((face * side + y) * side + x) * channels + channel;
          texels[at] = Math.min(texels[at]!, Math.round((away / reach) * FARTHEST));
        }
      }
    }
  };
  for (const { points } of paths) {
    for (let index = 1; index < points.length; index++) {
      const [from, to] = [points[index - 1]!, points[index]!];
      const along = sub(to, from);
      const whole = dot(along, along);
      const awayFrom: Metres = (x, y, z) => {
        const [px, py, pz] = [x - from[0], y - from[1], z - from[2]];
        const share = Math.min(1, Math.max(0, (px * along[0] + py * along[1] + pz * along[2]) / whole));
        return distanceOver(px - along[0] * share, py - along[1] * share, pz - along[2] * share) * PLANET.radius;
      };
      stamp(0, normalize(add(from, to)), reach + (Math.sqrt(whole) * PLANET.radius) / 2, awayFrom);
      yield;
    }
  }
  for (const [channel, { up, radius }] of [...structures.map((disc) => [1, disc] as const), ...paved.map((disc) => [0, disc] as const)]) {
    stamp(channel, up, reach + radius, (x, y, z) => distanceOver(x - up[0], y - up[1], z - up[2]) * PLANET.radius - radius);
    yield;
  }
  if (trailSide) yield* stampTrails(texels, trailSide);
  return {
    texels,
    pathMetres: (direction) => {
      const face = dominantFace(direction);
      const { normal, right, down } = FACES[face]!;
      const facing = dot(normal, direction);
      const [column, row] = [texelAt(unwarp(dot(right, direction) / facing)), texelAt(unwarp(dot(down, direction) / facing))];
      return (texels[((face * side + row) * side + column) * channels]! / FARTHEST) * reach;
    },
  };
}
