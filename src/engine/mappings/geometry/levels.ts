/** @central How finely a body is laid for an eye at some distance, for anything that has a front all round: a boulder, a cliff, a drum. Its size on the screen alone decides. `BODY_LEVELS.around` are the sides each level has, and a level serves as long as its corners stay `apart` pixels from each other, so the card is never asked for corners that no eye could tell. `levelsFor` keeps the levels up to the most a body may have. `levelSeen` names the level for a pixel, and how much of it still `stands` before it has settled into the next one: a mesh that knows where its corners lie on the next level goes over into it without a jump. Pixels are counted in the body's own measure, so a pebble and a mountain of one shape share their meshes. */
import { standsBefore } from './settles.wgsl.ts';

export const BODY_LEVELS = { around: [160, 96, 48, 24, 14], apart: 20 } as const;

export interface BodyLevel {
  readonly around: number;
  readonly first: number;
  readonly last: number;
}

export interface LevelSeen {
  readonly level: number;
  readonly stands: number;
}

const sidesApart = (reach: number, around: number): number => (2 * Math.PI * reach) / around;

export function levelsFor(reach: number, most: number, closest: number): readonly BodyLevel[] {
  const sides = [most, ...BODY_LEVELS.around.filter((around) => around < most)];
  const lasts = sides.map((_, index) => (index + 1 < sides.length ? sidesApart(reach, sides[index + 1]!) / BODY_LEVELS.apart : Infinity));
  return sides.map((around, index) => ({ around, first: index === 0 ? closest : lasts[index - 1]!, last: lasts[index]! }));
}

export function levelSeen(levels: readonly BodyLevel[], metresPerPixel: number): LevelSeen {
  const found = levels.findIndex(({ last }) => metresPerPixel < last);
  const level = found < 0 ? levels.length - 1 : found;
  const { last } = levels[level]!;
  return { level, stands: last === Infinity ? 1 : standsBefore(last, metresPerPixel) };
}
