/** @central What a surface does with light, measured the way renderers of real materials do: how rough it is decides how far a gleam spreads, how much it reflects head on decides how strong it is, and any surface mirrors more at a grazing look. `gleam` gives the sun's own reflection and `glazed` the share of the sky a surface mirrors. MATERIALS names the ones the planets are built of, so bare rock, fresh snow and dark paint are the same everywhere. */
import { f } from '../math/wgsl-values.ts';

export interface Material {
  readonly rough: number;
  readonly headOn: number;
}

export const MATERIALS = {
  bareRock: { rough: 0.62, headOn: 0.04 },
  wetRock: { rough: 0.3, headOn: 0.04 },
  freshSnow: { rough: 0.48, headOn: 0.02 },
  darkPaint: { rough: 0.24, headOn: 0.05 },
  horn: { rough: 0.27, headOn: 0.045 },
} as const satisfies Record<string, Material>;

export const materialWgsl = ({ rough, headOn }: Material): string => `Material(${f(rough)}, ${f(headOn)})`;

export const MATERIALS_WGSL = `
struct Material {
  rough: f32,
  headOn: f32,
}

fn grazingShare(headOn: f32, facing: f32) -> f32 {
  return headOn + (1.0 - headOn) * pow(max(1.0 - facing, 0.0), 5.0);
}

fn gleamOf(made: Material, n: vec3f, view: vec3f, light: vec3f) -> f32 {
  let halfway = normalize(view + light);
  let a = made.rough * made.rough;
  let facing = max(dot(n, halfway), 0.0);
  let spread = facing * facing * (a * a - 1.0) + 1.0;
  let lit = max(dot(n, light), 0.0);
  let seen = max(dot(n, view), 0.05);
  let k = (made.rough + 1.0) * (made.rough + 1.0) / 8.0;
  return a * a / (spread * spread) * grazingShare(made.headOn, dot(view, halfway)) * lit / (4.0 * mix(lit, 1.0, k) * mix(seen, 1.0, k));
}

fn glazed(made: Material, n: vec3f, view: vec3f) -> f32 {
  return grazingShare(made.headOn, max(dot(n, view), 0.0)) * (1.0 - made.rough) * (1.0 - made.rough);
}
`;
