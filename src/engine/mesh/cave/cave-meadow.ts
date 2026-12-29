/** @central The grass of the land of roots where it grows on into the first cave: every face of the rock that looks up is cut into the sods that the meadow's own grass is sown on (strewn/sods.ts), as thick as outside by the mouth, thinner and shorter until none is left before the next cave begins. A sod carries the light that was baked into the rock under it: `packedLight` puts the glow of the moss and the share of daylight into one number. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { CAVE_MEADOW, turfAt } from '../../world/cave/cave-turf.ts';
import type { CaveShape } from '../../world/cave/cave-shape.ts';
import type { Spot } from '../../world/cave/cave-plan.ts';
import { ROOT_FLOWERS } from '../../world/root-flowers.ts';
import { type Growth, type LaidSods, laySods, sodsOver, type Triangle } from '../strewn/sods.ts';
import type { RockSkin } from './cave-load.ts';
import { CAVE_MESH, CAVE_VERTEX_BYTES } from './cave-mesh.ts';

export const packedLight = (lit: number, day: number): number => Math.floor(Math.min(1, lit) * CAVE_MEADOW.shades) + Math.min(0.99, day);

export function sowMeadow(shape: Pick<CaveShape, 'column'>, { vertices, triangles, tiles }: RockSkin): LaidSods {
  const [metres, signed, bytes, stride] = [new Float32Array(vertices), new Int8Array(vertices), new Uint8Array(vertices), CAVE_VERTEX_BYTES / 4];
  const placeOf = (corner: number): Spot => [metres[corner * stride]!, metres[corner * stride + 1]!, metres[corner * stride + 2]!];
  const litAt = (corner: number): number => Math.max(...[0, 1, 2].map((channel) => bytes[corner * CAVE_VERTEX_BYTES + 16 + channel]! / 255)) ** 2 * CAVE_MESH.lightScale;
  const dayAt = (corner: number): number => (bytes[corner * CAVE_VERTEX_BYTES + 19]! / 255) ** 2;
  const levelAt = (corner: number): number => signed[corner * CAVE_VERTEX_BYTES + 13]! / 127;
  const growthOn = (corners: readonly number[], spot: Vec3, shares: Vec3): Growth | undefined => {
    const share = turfAt(shape, spot[0], spot[2]);
    if (share <= 0) return undefined;
    const blended = (of: (corner: number) => number): number => shares.reduce((sum, part, own) => sum + part * of(corners[own]!), 0);
    return {
      tall: CAVE_MEADOW.shortest + (1 - CAVE_MEADOW.shortest) * share * smoothstep(0, CAVE_MEADOW.troddenUntil, spot[2]),
      grows: Math.min(1, share * CAVE_MEADOW.closes),
      light: packedLight(blended(litAt), blended(dayAt)),
    };
  };
  const sods = tiles.flatMap(({ first, count, baseVertex }) => Array.from({ length: count / 3 }, (_, index) => first + index * 3).flatMap((at) => {
    const corners = [0, 1, 2].map((other) => baseVertex + triangles[at + other]!);
    if (corners.reduce((sum, corner) => sum + levelAt(corner), 0) / 3 < CAVE_MEADOW.levelFrom) return [];
    return [...sodsOver(corners.map(placeOf) as unknown as Triangle, (spot, shares) => growthOn(corners, spot, shares))];
  }));
  return laySods(sods, ROOT_FLOWERS.share);
}
