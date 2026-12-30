/** @central The grass as it is seen from where no blade can be told apart any more. The ground itself wears it: `swardShown` rises from 0 near the lens to 1 before the blades and clumps go, so there is grass under them when they fade and never a bare floor. `swardTint` paints the tufts with the roots and tips of the planet's own blades, `gustsOver` rolls the same `windWave` the blades bow to, gathered into gusts and into weather that crosses whole hills, and `swardGleam` is what the sun makes of the tips they lay over, `swardMoonlight` what the moon does by night. Everything has its true size in metres and settles into its mean by `stillSeen`, so the grass grows calm with distance and never shimmers: first the tufts go, then the waves, then the gusts. FAR_SWARD holds the measures. */
import { SEEN_FROM_AFAR_WGSL } from '../../techniques/index.ts';
import type { BladePaint, Paint } from '../../world/meadow-paint.ts';
import { PREVAILING, WIND_WAVES } from '../../world/wind-params.ts';
import { WIND_WAVE_WGSL } from '../../world/wind.wgsl.ts';
import { SILK } from '../../world/silk.ts';
import { MEADOW_GRASS_LOOK } from './grass.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FAR_SWARD = {
  shownFrom: [10, 24],
  tuftMetres: [0.34, 0.95, 2.7],
  tuftWeights: [0.62, 0.5, 0.3],
  tuftsLieAlong: 2.2,
  tipsMean: 0.45,
  ragged: 0.5,
  crest: 1.12,
  hollow: 0.5,
  meanShade: SILK.meanShade,
  gustMetres: [17, 46, 210],
  gustSpeeds: [3.6, 5, 11],
  gustsFrom: [-0.3, 0.4],
  windFeltFrom: [0.5, 5],
  waveLight: 0.34,
  gleam: 0.5,
  gleamTight: 10,
  leansBy: 0.55,
  glow: 0.55,
  glowTight: 3,
  moonlit: 0.75,
  waveSeenUntil: [0.03, 0.08],
  silkSeenUntil: [0.08, 0.75],
} as const;

const S = FAR_SWARD;
const times = (one: Paint, other: Paint): Paint => [one[0] * other[0], one[1] * other[1], one[2] * other[2]];
const listed = (values: readonly number[]): string => `array<f32, ${values.length}>(${values.map(f).join(', ')})`;

export const farSwardWgsl = ({ root, tip, deepClump, sunnyClump, glow }: BladePaint): string => `
${SEEN_FROM_AFAR_WGSL}
${WIND_WAVE_WGSL}
const TUFT_METRES = ${listed(S.tuftMetres)};
const TUFT_WEIGHTS = ${listed(S.tuftWeights)};
const GUST_METRES = ${listed(S.gustMetres)};
const GUST_SPEEDS = ${listed(S.gustSpeeds)};
const BLOWS_TOWARDS = ${vec3(PREVAILING)};

fn swardShown(viewDistance: f32) -> f32 {
  return smoothstep(${f(S.shownFrom[0])}, ${f(S.shownFrom[1])}, viewDistance);
}

fn tuftsAt(flat: vec3f, metresPerPixel: f32) -> f32 {
  let lying = flat - BLOWS_TOWARDS * (dot(flat, BLOWS_TOWARDS) * ${f(1 - 1 / S.tuftsLieAlong)});
  var tufts = 0.0;
  for (var size = 0u; size < ${S.tuftMetres.length}u; size++) {
    let seen = stillSeen(TUFT_METRES[size], metresPerPixel);
    if (seen > 0.0) {
      tufts += seen * TUFT_WEIGHTS[size] * gradientNoise3(lying / TUFT_METRES[size], SEED + 290u + size);
    }
  }
  return tufts;
}

fn gustsOver(p: vec3f, metresPerPixel: f32) -> f32 {
  let seconds = frame.camera.w;
  var gusts = 0.0;
  for (var size = 0u; size < ${S.gustMetres.length}u; size++) {
    let place = (p - BLOWS_TOWARDS * (seconds * GUST_SPEEDS[size])) / GUST_METRES[size];
    gusts += stillSeen(GUST_METRES[size], metresPerPixel) * gradientNoise3(place, SEED + 294u + size);
  }
  let wave = mix(0.5, windWave(p, seconds), 1.0 - smoothstep(${f(S.waveSeenUntil[0])}, ${f(S.waveSeenUntil[1])}, metresPerPixel / ${f(WIND_WAVES.metres)}));
  return smoothstep(${f(S.gustsFrom[0])}, ${f(S.gustsFrom[1])}, gusts) * (0.35 + 0.65 * wave) * smoothstep(${f(S.windFeltFrom[0])}, ${f(S.windFeltFrom[1])}, frame.windCentre.w);
}

fn swardTint(tufts: f32, shade: f32, gusts: f32) -> vec3f {
  let tips = clamp(${f(S.tipsMean)} + tufts, 0.0, 1.0);
  return mix(${vec3(times(root, deepClump))}, ${vec3(times(tip, sunnyClump))}, tips) * mix(${f(S.crest)}, ${f(S.hollow)}, shade) * (1.0 + ${f(S.waveLight)} * (gusts - 0.3));
}

fn swardGleam(n: vec3f, view: vec3f, sun: vec3f, gusts: f32) -> vec3f {
  let laid = normalize(n + (BLOWS_TOWARDS - n * dot(BLOWS_TOWARDS, n)) * (${f(S.leansBy)} * gusts));
  let gleam = pow(clamp(dot(laid, normalize(sun + view)), 0.0, 1.0), ${f(S.gleamTight)}) * (0.25 + gusts);
  let through = shinesThrough(dot(-view, sun), ${f(S.glowTight)}) * (0.6 + 0.4 * gusts);
  return ${f(S.gleam)} * gleam + ${vec3(glow)} * (${f(S.glow)} * through);
}

fn swardMoonlight(up: vec3f, view: vec3f, night: f32, gusts: f32) -> f32 {
  let moon = normalize(frame.moon.xyz + up * 1e-4);
  let along = dot(normalize(up + BLOWS_TOWARDS - up * dot(BLOWS_TOWARDS, up)), normalize(moon + view));
  return ${f(S.moonlit)} * pow(max(1.0 - along * along, 0.0), ${f(MEADOW_GRASS_LOOK.glossTight)}) * night * smoothstep(0.0, 0.2, dot(up, moon)) * (0.8 + 0.4 * gusts);
}
`;
