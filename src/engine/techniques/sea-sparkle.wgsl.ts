/** @central The blue light of living water at night. Tiny swimmers, sea sparkle, flash wherever the water round them is stirred, so this light is asked only how the water is stirred (`Stirred`): a `veil` where a breaking wave churns it from within, a `line` where its foam stands at an edge, and `sparks` where a thin sheet still runs over the sand. It never asks who stirs, so surf, steps, hulls and the jet of a board all wake it. Each layer is finer than the one before and settles into its own mean before a pixel is too wide to show it: veils of metres folded into each other, strands of a hand, and sparks of three sizes that lie askew by Perlin noise, flash up and die away each at its own time. It is light of its own and no light of the night, yet only the dark shows it, so by day nothing of it is worked out (`isSparkling`). The sea gives the whole of it, a lake a `inLakes`th. It needs GRADIENT_NOISE_WGSL and SEEN_FROM_AFAR_WGSL. */
import { f, vec3 } from '../math/wgsl-values.ts';
import { NIGHT_HOLDS } from '../world/night-light.ts';

export const SEA_SPARKLE = {
  tints: { veil: [0.0, 0.085, 0.42], line: [0.03, 0.5, 1.0], spark: [0.16, 0.78, 1.25] },
  glows: { veil: 0.85, line: 1.05, sparks: 4.5 },
  folds: { metres: 1.9, drifts: 0.16, warps: 0.8 },
  strands: { metres: 0.45, shades: 0.5 },
  grains: { metres: 0.09, shades: 0.35 },
  sparks: [
    { metres: 0.21, size: 0.015, seconds: 2.6, share: 0.9 },
    { metres: 0.1, size: 0.0075, seconds: 1.7, share: 0.9 },
    { metres: 0.045, size: 0.0024, seconds: 1.1, share: 0.7 },
  ],
  askew: 0.3,
  leastPixels: 0.75,
  halo: 0.16,
  dimmest: 0.05,
  dies: 2.5,
  foams: { veil: 0.3, line: 0.55 },
  rings: { veil: 0.5, sparks: 0.8 },
  inLakes: 0.6,
  lakes: { runsFrom: 0.25, runsBy: 0.7, sheet: 0.14 },
  leastStirred: 0.004,
  leastNight: 0.02,
} as const;

const S = SEA_SPARKLE;
const MEAN_FLASH = (1 - Math.exp(-S.dies)) / S.dies;
const flashMean = ({ metres, size, share }: (typeof S.sparks)[number]): number => share * MEAN_FLASH * Math.PI * (size / metres) ** 2;

export const SEA_SPARKLE_WGSL = `
struct Stirred { veil: f32, line: f32, sparks: f32 }

fn isSparkling() -> bool {
  return ${NIGHT_HOLDS} > ${f(S.leastNight)};
}

fn stirredByRings(crest: f32, foam: f32) -> Stirred {
  let heaves = min(abs(crest), 1.0);
  return Stirred(foam * ${f(S.foams.veil)} + heaves * ${f(S.rings.veil)}, foam * ${f(S.foams.line)}, min(foam + heaves * ${f(S.rings.sparks)}, 1.0));
}

fn stirredInLake(rings: Stirred, laps: f32, metres: f32, speed: f32) -> Stirred {
  let stands = ${f(S.inLakes)} * (1.0 - smoothstep(${f(S.lakes.runsFrom)}, ${f(S.lakes.runsBy)}, speed));
  let sheet = exp(-metres / ${f(S.lakes.sheet)});
  return Stirred(stands * max(rings.veil, 0.35 * sheet), stands * max(rings.line, laps), stands * max(rings.sparks, sheet));
}

fn stirredMost(one: Stirred, other: Stirred) -> Stirred {
  return Stirred(max(one.veil, other.veil), max(one.line, other.line), max(one.sparks, other.sparks));
}

fn sparksOf(at: vec3f, up: vec3f, view: vec3f, metres: f32, size: f32, lasts: f32, share: f32, mean: f32, metresPerPixel: f32, seconds: f32, seed: u32) -> f32 {
  let shown = stillSeen(metres * 0.5, metresPerPixel);
  if (shown <= 0.0) {
    return share * mean;
  }
  let askew = vec3f(gradientNoise3(at / (metres * 2.7), seed), gradientNoise3(at.yzx / (metres * 2.7), seed + 1u), gradientNoise3(at.zxy / (metres * 2.7), seed + 2u));
  let lies = (at + askew * metres * ${f(S.askew)}) / metres;
  let faces = abs(up);
  let level = select(select(vec3f(1.0, 1.0, 0.0), vec3f(1.0, 0.0, 1.0), faces.y >= faces.z), vec3f(0.0, 1.0, 1.0), faces.x >= faces.y && faces.x >= faces.z);
  let cell = floor(lies) * level;
  let chances = hash3(vec3i(cell), seed + 3u);
  let born = vec3f(f32(chances & 255u), f32((chances >> 8u) & 255u), f32((chances >> 16u) & 255u)) / 255.0;
  let own = f32(chances >> 24u) / 255.0;
  let beside = (lies - cell - (0.28 + 0.44 * born)) * level * metres;
  let off = beside - (vec3f(1.0) - level) * dot(beside, up) / dot(up, vec3f(1.0) - level);
  let seen = off - view * dot(off, view);
  let clock = fract(seconds / (lasts * (0.7 + 0.6 * born.y)) + own * 7.0);
  let flash = smoothstep(0.0, 0.06, clock) * exp(-${f(S.dies)} * clock);
  let speck = size * (0.55 + 0.9 * born.z * born.z);
  let wide = max(speck, metresPerPixel * ${f(S.leastPixels)});
  let far = length(seen) / wide;
  let light = (exp(-far * far) + ${f(S.halo)} * exp(-0.35 * far * far)) * (speck * speck) / (wide * wide) * sqrt(wide / speck);
  let burns = light * flash;
  return mix(share * mean, burns * burns / (burns + ${f(S.dimmest)}) * step(fract(own * 13.0), share), shown);
}

fn seaSparkle(at: vec3f, up: vec3f, view: vec3f, stirred: Stirred, metresPerPixel: f32, seconds: f32) -> vec3f {
  if (max(stirred.veil, max(stirred.line, stirred.sparks)) < ${f(S.leastStirred)}) {
    return vec3f(0.0);
  }
  let drift = vec3f(seconds * ${f(S.folds.drifts)});
  let broad = gradientNoise3(at / ${f(S.folds.metres)} + drift, 311u);
  let torn = vec3f(broad, -broad, 0.5 * broad) * ${f(S.folds.warps)};
  let folded = gradientNoise3(at / ${f(S.folds.metres * 0.37)} + torn * 2.0 - drift * 1.7, 313u);
  let strands = gradientNoise3(at / ${f(S.strands.metres)} + torn * 4.0 + drift * 2.0, 317u) * stillSeen(${f(S.strands.metres * 0.5)}, metresPerPixel);
  let grains = gradientNoise3(at / ${f(S.grains.metres)} + torn * 6.0, 331u) * stillSeen(${f(S.grains.metres * 0.5)}, metresPerPixel);
  let smoke = smoothstep(-0.45, 0.6, broad + 0.6 * folded) * (1.0 + ${f(S.strands.shades)} * 2.0 * strands + ${f(S.grains.shades)} * grains);
  let veil = stirred.veil * (0.15 + 1.5 * smoke * smoke);
  let line = stirred.line * clamp(0.75 + 0.9 * folded + 0.9 * strands + 0.8 * grains, 0.1, 1.6);
  var sparks = 0.0;
  if (stirred.sparks > ${f(S.leastStirred)}) {
    ${S.sparks.map((kind, which) => `sparks += sparksOf(at, up, view, ${f(kind.metres)}, ${f(kind.size)}, ${f(kind.seconds)}, ${f(kind.share)} * stirred.sparks, ${f(flashMean(kind) / kind.share)}, metresPerPixel, seconds, ${341 + 10 * which}u);`).join('\n    ')}
  }
  let hot = veil * veil * 0.55 + line;
  return ${NIGHT_HOLDS} * (${vec3([...S.tints.veil])} * veil * ${f(S.glows.veil)} + ${vec3([...S.tints.line])} * hot * ${f(S.glows.line)} + ${vec3([...S.tints.spark])} * sparks * ${f(S.glows.sparks)});
}
`;
