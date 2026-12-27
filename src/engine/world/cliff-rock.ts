/** @central The rock of steep walls: river channels, falls and the flanks of mountains. A recipe with `cliffs` gets walls that show how they came to be, in bent layers of lighter and darker stone cut by upright cracks, with moss on whatever ledge lies flat enough. Where the ground lies flatter than `endsAt`, as in the bed of a river, it is bare ground and no cliff. `daylight` is how much of the open sky still reaches a wall that turns its back to the sun, with what the wall across sends back, so its shade shows the stone instead of the night. Measures are metres. */
export interface CliffRock {
  readonly layers: { readonly metres: number; readonly bends: number; readonly bendMetres: number; readonly tints: readonly [readonly [number, number, number], readonly [number, number, number]] };
  readonly cracks: { readonly metres: number; readonly tall: number; readonly dark: number };
  readonly moss: { readonly from: number; readonly full: number; readonly tint: readonly [number, number, number]; readonly patchMetres: number };
  readonly daylight: number;
  readonly endsAt: readonly [number, number];
}

const f = (value: number): string => value.toFixed(4);
const vector = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export const cliffRockWgsl = (cliffs: CliffRock | undefined): string => {
  if (!cliffs) return '';
  const { layers, cracks, moss, endsAt } = cliffs;
  return `
fn cliffRock(p: vec3f, up: vec3f, flatness: f32, own: vec3f, metresPerPixel: f32) -> vec3f {
  let high = dot(p, up);
  let bend = gradientNoise3(p / ${f(layers.bendMetres)}, 640u) * ${f(layers.bends)};
  let layer = gradientNoise3(vec3f((high + bend) / ${f(layers.metres)}, 0.5, 0.5), 641u) + 0.5 * gradientNoise3(vec3f((high + bend) * 3.1 / ${f(layers.metres)}, 0.5, 0.5), 642u);
  let across = (p - up * high * ${f(1 - 1 / cracks.tall)}) / ${f(cracks.metres)};
  let seen = 1.0 - smoothstep(0.2, 0.7, metresPerPixel / ${f(cracks.metres)});
  let crack = seen * (1.0 - smoothstep(0.02, 0.16, abs(gradientNoise3(across, 643u))));
  let stone = own * mix(${vector(layers.tints[0])}, ${vector(layers.tints[1])}, smoothstep(-0.4, 0.4, layer)) * (1.0 - ${f(cracks.dark)} * crack);
  let mossy = smoothstep(${f(moss.from)}, ${f(moss.full)}, flatness + 0.35 * gradientNoise3(p / ${f(moss.patchMetres)}, 644u));
  return mix(mix(stone, ${vector(moss.tint)}, mossy), own, smoothstep(${endsAt.map(f).join(', ')}, flatness));
}
`;
};
