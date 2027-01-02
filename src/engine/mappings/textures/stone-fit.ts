/** @central How broken stones are fitted to each other on a face, for whoever paints them and for whoever lays them, so a joint that is seen is the joint that is felt. A face counts metres along its courses and up them, the face is bent a little so that no joint runs straight, and every cell of it holds one stone whose middle strays by its own chances. `STONE_FIT_WGSL` writes the same formulas for a shader, and any change belongs in both. It imports only math, so layered geometry (mappings/geometry/fitted.ts) may share it as it shares the heeds. */
import { hash3 } from '../../math/noise.ts';
import { f } from '../../math/wgsl-values.ts';

export const STONE_FIT = { strays: 0.66, bends: { by: 0.1, broad: [0.62, 6.7, 2.1], narrow: [0.38, 17.3, 9.1] }, salt: 2203, dice: 4093 } as const;

type Pair = readonly [along: number, up: number];

export interface FittedStone {
  readonly middle: Pair;
  readonly own: readonly [number, number, number, number];
}

const { strays, bends: { by, broad, narrow }, salt, dice: FACES } = STONE_FIT;

export const stoneBend = ([x, y]: Pair): Pair => [
  by * (broad[0] * Math.sin(y * broad[1]) + narrow[0] * Math.sin(x * narrow[1] + y * narrow[2])),
  by * (broad[0] * Math.sin(x * broad[1] + broad[2]) + narrow[0] * Math.sin(y * narrow[1] + x * narrow[2])),
];

export function stoneIn(column: number, row: number, dice: number): FittedStone {
  const chance = hash3(column, row, Math.trunc(dice * FACES), salt);
  const own = [0, 8, 16, 24].map((shift) => ((chance >>> shift) & 255) / 255) as unknown as FittedStone['own'];
  return { own, middle: [column + 0.5 + strays * (own[0] - 0.5), row + 0.5 + strays * (own[1] - 0.5)] };
}

export const STONE_FIT_WGSL = `
fn stoneChance(cell: vec2i, dice: f32) -> vec4f {
  let h = hash3(vec3i(cell, i32(dice * ${f(FACES)})), ${salt}u);
  return vec4f(f32(h & 255u), f32((h >> 8u) & 255u), f32((h >> 16u) & 255u), f32(h >> 24u)) / 255.0;
}

fn stoneMiddle(cell: vec2i, chance: vec4f) -> vec2f {
  return vec2f(cell) + 0.5 + ${f(strays)} * (chance.xy - 0.5);
}

fn stoneBend(at: vec2f) -> vec2f {
  return ${f(by)} * (${f(broad[0])} * sin(at.yx * ${f(broad[1])} + vec2f(0.0, ${f(broad[2])})) + ${f(narrow[0])} * sin(at * ${f(narrow[1])} + at.yx * ${f(narrow[2])}));
}
`;
