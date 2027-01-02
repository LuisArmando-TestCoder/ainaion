/** @central Which part of a picture a level water fills. A mirrored view is only ever looked at through its water, so whatever could show nowhere but beside that water need not be found, sorted or drawn. `waterInPicture` takes the pieces of water in view and the height they lie at, and gives the part that holds all of them and nothing above the horizon of the water, null when none shows. `mirroredPart` tells where the same part lies in the picture of the eye under the water, which is turned left to right and a little wider, and leaves room for what waves bend into it. */
import { add, anyPerpendicular, cross, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { type Opening, outlookThrough } from './outlook.ts';
import type { ScreenRegion } from './portal.ts';
import type { ViewingLens } from './in-view.ts';

export const WATER_IN_PICTURE = { gives: 1.1, wavesBend: 0.2 } as const;

export interface LevelWater {
  readonly middle: Vec3;
  readonly reach: number;
}

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

function boxRound({ middle, reach }: LevelWater, radius: number): readonly Opening[] {
  const up = normalize(middle);
  const aside = anyPerpendicular(up);
  const ahead = cross(up, aside);
  const wide = reach + WATER_IN_PICTURE.gives;
  const dips = radius * (1 - Math.cos(Math.min(Math.PI / 2, (wide * Math.SQRT2) / radius)));
  const faceAt = (height: number): readonly Vec3[] => CORNERS.map(([x, z]) => add(scale(up, height), add(scale(aside, x * wide), scale(ahead, z * wide))));
  const [top, bottom] = [faceAt(radius + WATER_IN_PICTURE.gives), faceAt(radius - dips - WATER_IN_PICTURE.gives)];
  return [top, bottom, ...CORNERS.map((_, side) => [top[side]!, top[(side + 1) % 4]!, bottom[(side + 1) % 4]!, bottom[side]!])];
}

function toTheHorizon(camera: Vec3, radius: number): LevelWater {
  const metres = Math.max(length(camera), radius);
  return { middle: camera, reach: radius * Math.acos(radius / metres) };
}

function shared(one: ScreenRegion, other: ScreenRegion): ScreenRegion | null {
  const both = { left: Math.max(one.left, other.left), top: Math.max(one.top, other.top), right: Math.min(one.right, other.right), bottom: Math.min(one.bottom, other.bottom) };
  return both.right > both.left && both.bottom > both.top ? both : null;
}

export const liesAt = ({ middle, reach }: LevelWater, radius: number): boolean => Math.abs(length(middle) - radius) < reach + WATER_IN_PICTURE.gives;

export function waterInPicture(radius: number, { viewProjection, camera }: ViewingLens, pieces?: readonly LevelWater[]): ScreenRegion | null {
  const belowHorizon = outlookThrough(boxRound(toTheHorizon(camera, radius), radius), viewProjection);
  if (!belowHorizon || !pieces) return belowHorizon;
  const held = outlookThrough(pieces.filter((piece) => liesAt(piece, radius)).flatMap((piece) => boxRound(piece, radius)), viewProjection);
  return held && shared(belowHorizon, held);
}

export function mirroredPart({ left, top, right, bottom }: ScreenRegion, widens: number): ScreenRegion {
  const { wavesBend } = WATER_IN_PICTURE;
  const across = (share: number): number => 0.5 - (share - 0.5) * widens;
  const down = (share: number): number => 0.5 + (share - 0.5) * widens;
  return { left: Math.max(0, across(right) - wavesBend), top: Math.max(0, down(top) - wavesBend), right: Math.min(1, across(left) + wavesBend), bottom: Math.min(1, down(bottom) + wavesBend) };
}
