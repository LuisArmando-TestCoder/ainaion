/** @central Reusing past frames. Each frame looks through the pixel grid at a slightly different point; the finish pass lines the last picture up with this one and averages them, so edges and noisy samples settle. The settled picture itself has no offset, so the way back from it always starts at the steady lens: starting at the offset one would shift the whole picture a little every frame, and every leaf edge would tremble. The pure rules live here: the offsets, how a lens takes one, and when the past no longer applies. */
import { invert, type Mat4, multiply } from '../math/mat4.ts';
import { distanceBetween, length, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/portal.ts';
import { PLANET } from '../world/terrain-params.ts';

export const TEMPORAL = {
  offsets: 8,
  cutMetres: 4,
  cutShareOfAltitude: 0.1,
  keepsUpTo: 170,
} as const;

export type Offset = readonly [x: number, y: number];

export interface Lens {
  readonly viewProjection: Mat4;
  readonly inverseViewProjection: Mat4;
}

export interface Past {
  readonly viewProjection: Mat4;
  readonly camera: Vec3;
  readonly seconds: number;
}

function matrixOf({ point, direction }: Passage): Mat4 {
  return new Float32Array([...direction([1, 0, 0]), 0, ...direction([0, 1, 0]), 0, ...direction([0, 0, 1]), 0, ...point([0, 0, 0]), 1]);
}

export function carriedPast(past: Past, passage: Passage): Past {
  return { ...past, viewProjection: multiply(past.viewProjection, invert(matrixOf(passage))), camera: passage.point(past.camera) };
}

function halton(index: number, base: number): number {
  let value = 0;
  let share = 1;
  for (let left = index; left > 0; left = Math.floor(left / base)) {
    share /= base;
    value += share * (left % base);
  }
  return value;
}

export function pixelOffset(frameIndex: number): Offset {
  const index = (frameIndex % TEMPORAL.offsets) + 1;
  return [halton(index, 2) - 0.5, halton(index, 3) - 0.5];
}

export function offsetInView(frameIndex: number, width: number, height: number): Offset {
  const [x, y] = pixelOffset(frameIndex);
  return [(2 * x) / width, (2 * y) / height];
}

export function offsetLens(lens: Lens, [x, y]: Offset): Lens {
  const viewProjection = new Float32Array(lens.viewProjection);
  const inverseViewProjection = new Float32Array(lens.inverseViewProjection);
  for (let i = 0; i < 4; i++) {
    viewProjection[i * 4]! += x * viewProjection[i * 4 + 3]!;
    viewProjection[i * 4 + 1]! += y * viewProjection[i * 4 + 3]!;
    inverseViewProjection[12 + i]! -= x * inverseViewProjection[i]! + y * inverseViewProjection[4 + i]!;
  }
  return { viewProjection, inverseViewProjection };
}

export function wayBack(steady: Lens, past: Pick<Past, 'viewProjection'> | undefined): { readonly inverseViewProjection: Mat4; readonly previousViewProjection: Mat4 } {
  return { inverseViewProjection: steady.inverseViewProjection, previousViewProjection: past?.viewProjection ?? steady.viewProjection };
}

export function sameShot(before: Vec3, now: Vec3, passed = 0): boolean {
  const altitude = Math.max(0, length(now) - PLANET.radius);
  return distanceBetween(before, now) < TEMPORAL.cutMetres + altitude * TEMPORAL.cutShareOfAltitude + TEMPORAL.keepsUpTo * Math.max(0, passed);
}
