/** @central How the world looks through the open menu. Nothing here has a shape of its own: every colour comes out of the light in the scene. First the lights are found, meaning whatever outshines the rest of the picture. Then a grating spreads each of them, red farther than blue, into streaks and mirrored ghosts, through glass whose grain wanders with time. Last, the picture is bent by the slope of that light and split into its colours, and the flares fall on it. A dark or even view gives little, the sun or the tree of light gives much, and it all moves when the view moves. */
import { defineStruct } from '../struct-layout.ts';
import { FINISH } from './finish.wgsl.ts';
import { COVER_WGSL } from './screen.wgsl.ts';

export const PRISM = {
  lightsDownscale: 8,
  flaresDownscale: 4,
  outshines: 1.35,
  mostOutshining: 14,
  gratings: 4,
  gratingSteps: 22,
  shortestWave: 0.35,
  streakReach: 0.62,
  streakStrength: 7,
  streakFalloff: 1.7,
  grainTurn: 0.55,
  grainScale: 1.7,
  driftPerSecond: 0.035,
  ghosts: [-0.55, -0.9, -1.45, 0.42],
  ghostStrength: 0.3,
  samples: 14,
  splitAtMiddle: 0.002,
  splitAtEdge: 0.02,
  splitInLight: 0.012,
  blurAtMiddle: 0.0008,
  blurAtEdge: 0.009,
  bend: 0.035,
  mostBend: 0.007,
  onObjects: 1.4,
  inAir: 0.62,
  leastLight: 0.05,
  brightestAtMiddle: 0.85,
  brightestAtEdge: 0.2,
  dimAtEdge: 0.55,
  grain: 0.1,
} as const;

export const PRISM_LENS = defineStruct('PrismLens', [{ name: 'menu', type: 'vec4f' }]);

const f = (value: number): string => value.toFixed(4);

const PRISM_BASE_WGSL = `
${PRISM_LENS.wgsl}
@group(0) @binding(0) var<uniform> lens: PrismLens;
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var smoothSampler: sampler;
${COVER_WGSL}
const TURN = 6.2831853;

fn luminance(color: vec3f) -> f32 {
  return dot(color, vec3f(0.2126, 0.7152, 0.0722));
}

fn spectrum(share: f32) -> vec3f {
  let away = (vec3f(share) - vec3f(0.8, 0.5, 0.2)) / 0.22;
  return exp(-away * away);
}

fn speckle(pixel: vec2f) -> f32 {
  let mixed = fract(vec3f(pixel.xyx) * 0.1031);
  let folded = mixed + dot(mixed, mixed.yzx + 33.33);
  return fract((folded.x + folded.y) * folded.z);
}
`;

export const PRISM_LIGHTS_WGSL = `
${PRISM_BASE_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let texel = 1.0 / vec2f(textureDimensions(picture));
  let middle = clip.xy * ${f(PRISM.lightsDownscale)} * texel;
  var tally = 0.0;
  for (var row = 0; row < 5; row++) {
    for (var column = 0; column < 7; column++) {
      let uv = (vec2f(f32(column), f32(row)) + 0.5) / vec2f(7.0, 5.0);
      tally += log2(max(luminance(textureSampleLevel(picture, smoothSampler, uv, 0.0).rgb), 1e-3));
    }
  }
  let usual = exp2(tally / 35.0);
  var gathered = vec3f(0.0);
  for (var y = 0; y < 4; y++) {
    for (var x = 0; x < 4; x++) {
      gathered += textureSampleLevel(picture, smoothSampler, middle + (vec2f(f32(x), f32(y)) * 2.0 - 3.0) * texel, 0.0).rgb;
    }
  }
  let relative = gathered / 16.0 / usual;
  let level = luminance(relative);
  let over = max(level - ${f(PRISM.outshines)}, 0.0);
  let kept = over / (1.0 + over / ${f(PRISM.mostOutshining)}) / max(level, 1e-4);
  return vec4f(relative * kept, usual);
}
`;

export const PRISM_FLARES_WGSL = `
${PRISM_BASE_WGSL}
fn glassGrain(at: vec2f, seconds: f32) -> f32 {
  let flow = at * ${f(PRISM.grainScale)};
  let first = flow + vec2f(sin(flow.y * 1.9 + seconds), cos(flow.x * 1.4 - seconds * 0.8));
  let second = first + 0.6 * vec2f(sin(first.y * 2.7 - seconds * 1.3), cos(first.x * 3.1 + seconds));
  return sin(second.x + second.y) * 0.6 + sin(second.x * 2.3 - second.y * 1.7) * 0.4;
}

fn lightAt(uv: vec2f) -> vec3f {
  let inside = smoothstep(vec2f(-0.02), vec2f(0.03), uv) * smoothstep(vec2f(1.02), vec2f(0.97), uv);
  return textureSampleLevel(picture, smoothSampler, uv, 0.0).rgb * inside.x * inside.y;
}

fn splitAt(place: vec2f, apart: vec2f) -> vec3f {
  return vec3f(lightAt(place + apart).r, lightAt(place).g, lightAt(place - apart).b);
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture)) * ${f(PRISM.lightsDownscale / PRISM.flaresDownscale)};
  let uv = clip.xy / size;
  let wide = vec2f(size.x / size.y, 1.0);
  let seconds = lens.menu.y * ${f(PRISM.driftPerSecond)} * TURN;
  let grain = glassGrain(uv * wide, seconds);
  let start = speckle(clip.xy);
  var flares = vec3f(0.0);
  for (var line = 0; line < ${PRISM.gratings}; line++) {
    let angle = f32(line) * ${f(Math.PI / PRISM.gratings)} + 0.35 + seconds * 0.15 + grain * ${f(PRISM.grainTurn)} * (0.4 + 0.3 * f32(line));
    let ruled = vec2f(cos(angle), sin(angle)) / wide * ${f(PRISM.streakReach)};
    let clean = 0.55 + 0.45 * sin(grain * 5.0 + f32(line) * 2.1 + seconds);
    for (var index = 0; index < ${PRISM.gratingSteps}; index++) {
      let far = (f32(index) + start) / ${f(PRISM.gratingSteps)};
      let light = lightAt(uv - ruled * far) + lightAt(uv + ruled * far);
      let wave = (far - ${f(PRISM.shortestWave)}) / ${f(1 - PRISM.shortestWave)};
      let color = mix(vec3f(0.6), spectrum(clamp(wave, -0.4, 1.0)) * 1.7, smoothstep(0.0, ${f(PRISM.shortestWave)}, far));
      flares += light * color * exp(-far * ${f(PRISM.streakFalloff)}) * clean;
    }
  }
  flares *= ${f(PRISM.streakStrength / (PRISM.gratings * PRISM.gratingSteps))};
  ${PRISM.ghosts.map((scale) => `flares += splitAt(vec2f(0.5) + (uv - 0.5) * ${f(1 / scale)}, (uv - 0.5) * ${f(0.09 / scale)}) * ${f(PRISM.ghostStrength)};`).join('\n  ')}
  let height = luminance(flares);
  return vec4f(flares, height / (1.0 + height));
}
`;

export const PRISM_WGSL = `
${PRISM_BASE_WGSL}
@group(0) @binding(3) var lights: texture_2d<f32>;
@group(0) @binding(4) var spread: texture_2d<f32>;

fn flareAt(uv: vec2f, texel: vec2f) -> vec4f {
  return (textureSampleLevel(spread, smoothSampler, uv, 0.0) * 2.0
    + textureSampleLevel(spread, smoothSampler, uv + texel * vec2f(1.5, 0.5), 0.0) + textureSampleLevel(spread, smoothSampler, uv + texel * vec2f(-0.5, 1.5), 0.0)
    + textureSampleLevel(spread, smoothSampler, uv + texel * vec2f(-1.5, -0.5), 0.0) + textureSampleLevel(spread, smoothSampler, uv + texel * vec2f(0.5, -1.5), 0.0)) / 6.0;
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  let uv = clip.xy / size;
  let wide = vec2f(size.x / size.y, 1.0);
  let open = lens.menu.x;
  let here = textureLoad(picture, vec2i(clip.xy), 0);
  if (open <= 0.0) {
    return here;
  }
  let texel = 1.0 / vec2f(textureDimensions(spread));
  let flare = flareAt(uv, texel);
  let reach = texel * 9.0;
  let slope = vec2f(flareAt(uv + vec2f(reach.x, 0.0), texel).a - flareAt(uv - vec2f(reach.x, 0.0), texel).a, flareAt(uv + vec2f(0.0, reach.y), texel).a - flareAt(uv - vec2f(0.0, reach.y), texel).a);
  let steep = length(slope);
  let bend = slope / max(steep, 1e-4) * min(steep * ${f(PRISM.bend * 4)}, ${f(PRISM.mostBend)}) / wide;
  let outward = uv - 0.5;
  let edge = smoothstep(0.12, 0.62, length(outward));
  let split = normalize(outward + vec2f(1e-4, 0.0)) * mix(${f(PRISM.splitAtMiddle)}, ${f(PRISM.splitAtEdge)}, edge) + slope * ${f(PRISM.splitInLight * 4)};
  let blur = mix(${f(PRISM.blurAtMiddle)}, ${f(PRISM.blurAtEdge)}, edge) * open;
  let start = speckle(clip.xy + lens.menu.z * 5.3);
  var gathered = vec3f(0.0);
  var weights = vec3f(0.0);
  for (var index = 0; index < ${PRISM.samples}; index++) {
    let share = (f32(index) + start) / ${f(PRISM.samples)};
    let turned = f32(index) * 2.3999632 + start * TURN;
    let aside = vec2f(cos(turned), sin(turned)) / wide * sqrt(share) * blur;
    let weight = spectrum(share);
    let seen = textureSampleLevel(picture, smoothSampler, uv + (bend + split * (share - 0.5)) * open + aside, 0.0);
    gathered += seen.rgb * weight * seen.a;
    weights += weight * seen.a;
  }
  let world = select(here.rgb, gathered / max(weights, vec3f(1e-4)), all(weights > vec3f(0.02)));
  let usual = textureSampleLevel(lights, smoothSampler, vec2f(0.5), 0.0).a;
  let lit = mix(here.rgb, world * (1.0 + flare.rgb * ${f(PRISM.onObjects)}) + flare.rgb * (usual + ${f(PRISM.leastLight)}) * ${f(PRISM.inAir)}, smoothstep(0.0, 0.35, open) * here.a);
  let underType = max(edge, max(smoothstep(0.42, 0.2, uv.x), smoothstep(0.5, 0.72, uv.y) * 0.9)) * open;
  let dimmed = lit * mix(1.0, ${f(PRISM.dimAtEdge)}, underType);
  let brightest = mix(${f(PRISM.brightestAtMiddle)}, ${f(PRISM.brightestAtEdge)}, underType);
  let over = luminance(dimmed) * ${f(FINISH.exposure)} / brightest;
  let held = mix(lit, dimmed / sqrt(1.0 + over * over), open);
  let speck = 1.0 + (speckle(clip.yx + lens.menu.z * 3.1 + 71.0) - 0.5) * ${f(PRISM.grain)} * open;
  return vec4f(held * speck, here.a);
}
`;
