/** @central The rock of steep walls: river channels, falls and the flanks of mountains. A recipe with `cliffs` gets walls that show how they came to be, in bent layers of lighter and darker stone cut by upright cracks, with moss on whatever ledge lies flat enough. `stone` is the colour of the rock itself, from dark to light, and `beds` how far its layers stand out one over the other: that relief turns the light on the wall, darkens what lies under a ledge, and is only worked out while a pixel is fine enough for things `seenAs` metres wide. Layers grown too thin to tell apart, as on a whole mountain seen from its foot, give way to the broad bent bands of `afar`: `takesOver` counts how much of a layer one pixel covers, and `fades` counts the same for the cracks, which would read as scribbles on a slope seen whole. Where the ground lies flatter than `endsAt`, as in the bed of a river, it is bare ground and no cliff. `daylight` is how much of the open sky still reaches a wall that turns its back to the sun, with what the wall across sends back, so its shade shows the stone instead of the night. Measures are metres. */
type Paint = readonly [number, number, number];

export interface CliffRock {
  readonly stone: readonly [Paint, Paint];
  readonly beds: { readonly metres: number; readonly blocks: number; readonly stand: number; readonly hollow: number; readonly seenAs: number };
  readonly layers: { readonly metres: number; readonly bends: number; readonly bendMetres: number; readonly tints: readonly [Paint, Paint]; readonly afar: { readonly metres: number; readonly bends: number; readonly bendMetres: number; readonly takesOver: readonly [number, number] } };
  readonly cracks: { readonly metres: number; readonly tall: number; readonly dark: number; readonly fades: readonly [number, number] };
  readonly moss: { readonly from: number; readonly full: number; readonly tint: Paint; readonly patchMetres: number };
  readonly daylight: number;
  readonly endsAt: readonly [number, number];
}

const THIN_BED = 0.15;

const f = (value: number): string => value.toFixed(4);
const vector = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export const cliffRockWgsl = (cliffs: CliffRock | undefined): string => {
  if (!cliffs) return '';
  const { stone, beds, layers, cracks, moss, endsAt } = cliffs;
  return `
fn cliffBend(p: vec3f) -> f32 {
  return gradientNoise3(p / ${f(layers.bendMetres)}, 640u) * ${f(layers.bends)};
}

fn cliffStep(noise: vec4f, half: f32) -> vec4f {
  let along = clamp(0.5 + 0.5 * noise.x / half, 0.0, 1.0);
  return vec4f(along * along * (3.0 - 2.0 * along), noise.yzw * (3.0 * along * (1.0 - along) / half));
}

fn cliffStands(p: vec3f, up: vec3f, metresAcross: f32) -> vec4f {
  let high = dot(p, up);
  let course = (high + cliffBend(p)) / ${f(beds.metres)};
  let bed = cliffStep(gradientNoiseDerivative3(vec3f(course, 0.5, 0.5), 645u), 0.1);
  var stands = vec4f(0.5 * bed.x, up * bed.y * ${f(0.5 / beds.metres)});
  let thin = stillSeen(${f(THIN_BED * beds.metres)}, metresAcross);
  if (thin > 0.0) {
    let ledge = cliffStep(gradientNoiseDerivative3(vec3f(course * 2.7, 3.5, 0.5), 646u), 0.12);
    let block = cliffStep(gradientNoiseDerivative3((p - up * high * 0.45) / ${f(beds.blocks)}, 647u), 0.14);
    stands += vec4f(0.2 * ledge.x + 0.3 * block.x - 0.25, up * ledge.y * ${f((0.2 * 2.7) / beds.metres)} + (block.yzw - up * dot(block.yzw, up) * 0.45) * ${f(0.3 / beds.blocks)}) * thin;
  }
  return stands + vec4f(0.25, 0.0, 0.0, 0.0);
}

fn cliffRock(p: vec3f, up: vec3f, flatness: f32, stands: f32, tone: f32, own: vec3f, metresPerPixel: f32) -> vec3f {
  let high = dot(p, up);
  let bend = cliffBend(p);
  let fine = 1.0 - smoothstep(${layers.afar.takesOver.map(f).join(', ')}, metresPerPixel / ${f(layers.metres)});
  var layer = 0.0;
  if (fine > 0.0) {
    layer += fine * (gradientNoise3(vec3f((high + bend) / ${f(layers.metres)}, 0.5, 0.5), 641u) + 0.5 * gradientNoise3(vec3f((high + bend) * 3.1 / ${f(layers.metres)}, 0.5, 0.5), 642u));
  }
  if (fine < 1.0) {
    layer += (1.0 - fine) * gradientNoise3(vec3f((high + bend + gradientNoise3(p / ${f(layers.afar.bendMetres)}, 649u) * ${f(layers.afar.bends)}) / ${f(layers.afar.metres)}, 0.5, 0.5), 650u);
  }
  let across = (p - up * high * ${f(1 - 1 / cracks.tall)}) / ${f(cracks.metres)};
  let seen = 1.0 - smoothstep(${cracks.fades.map(f).join(', ')}, metresPerPixel / ${f(cracks.metres)});
  var crack = 0.0;
  if (seen > 0.0) {
    crack = seen * (1.0 - smoothstep(0.02, 0.16, abs(gradientNoise3(across, 643u))));
  }
  let raw = mix(${vector(stone[0])}, ${vector(stone[1])}, clamp(tone, 0.0, 1.0)) * mix(${f(beds.hollow)}, 1.0, smoothstep(0.1, 0.75, stands));
  let stone = raw * mix(${vector(layers.tints[0])}, ${vector(layers.tints[1])}, smoothstep(-0.4, 0.4, layer)) * (1.0 - ${f(cracks.dark)} * crack);
  let mossy = smoothstep(${f(moss.from)}, ${f(moss.full)}, flatness + 0.35 * gradientNoise3(p / ${f(moss.patchMetres)}, 644u));
  return mix(mix(stone, ${vector(moss.tint)}, mossy), own, smoothstep(${endsAt.map(f).join(', ')}, flatness));
}
`;
};
