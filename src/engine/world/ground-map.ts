/** @central A picture of the whole planet's ground that says, for every spot, how far away the nearest path is and how far the nearest structure. Paved ground counts as path, so nothing grows through its stones. Distances are whole up to GROUND_MAP.reach metres and stop there. Grass, flowers, pillars, trees and the ground's own colour all read this one picture, and the trails of the woods are laid over it, so they agree on where a path runs. */
import { hurried, type Patient } from '../math/patience.ts';
import { add, dot, normalize, sub, type Vec3 } from '../math/vec3.ts';
import { dominantFace, FACES, unwarp } from './cube-sphere.ts';
import { projectOntoFace } from './grass-field.ts';
import type { Path } from './paths.ts';
import { PLANET } from './terrain-params.ts';

export const GROUND_MAP = { side: 1024, reach: 4, channels: 2 } as const;

export interface Disc {
  readonly up: Vec3;
  readonly radius: number;
}

export interface GroundMap {
  readonly texels: Uint8Array<ArrayBuffer>;
  readonly pathMetres: (direction: Vec3) => number;
}

const { side, reach, channels } = GROUND_MAP;
const FARTHEST = 255;
const TEXEL_METRES = ((Math.PI / 2) * PLANET.radius) / side;
const SQUEEZED = 1.5;
const slants = Float64Array.from({ length: side }, (_, texel) => Math.tan((((texel + 0.5) / side) * 2 - 1) * (Math.PI / 4)));

const distanceOver = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);

type Metres = (x: number, y: number, z: number) => number;

const texelAt = (coordinate: number): number => Math.min(side - 1, Math.max(0, Math.floor((coordinate * 0.5 + 0.5) * side)));

export const createGroundMap = (paths: readonly Path[], structures: readonly Disc[], paved: readonly Disc[] = []): GroundMap => hurried(createGroundMapPatiently(paths, structures, paved));

export function* createGroundMapPatiently(paths: readonly Path[], structures: readonly Disc[], paved: readonly Disc[] = []): Patient<GroundMap> {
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
