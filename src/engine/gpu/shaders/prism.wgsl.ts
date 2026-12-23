/** @central How the world looks through the open menu: light splits into its colours toward the edges, panes of glass drift past and bend what is behind them, beams fall across the picture and rainbows lie on the objects themselves. Everything is scaled by how far the menu is open, so a closed menu leaves the picture untouched. */
import { defineStruct } from '../struct-layout.ts';
import { FINISH } from './finish.wgsl.ts';
import { COVER_WGSL } from './screen.wgsl.ts';

export const PRISM = {
  samples: 16,
  splitAtMiddle: 0.003,
  splitAtEdge: 0.034,
  blurAtMiddle: 0.0012,
  blurAtEdge: 0.013,
  panes: 11,
  paneSmallest: 0.028,
  paneLargest: 0.085,
  paneDrift: [0.011, 0.019],
  paneSplit: 0.011,
  paneBend: 0.32,
  paneLight: 1.5,
  smearFrom: 0.6,
  beamStrength: 1.1,
  beamSplit: 0.035,
  rainbowMetres: 7,
  rainbowReach: 90,
  rainbowStrength: 1.5,
  ghostStrength: 0.05,
  leastLight: 0.12,
  brightestAtMiddle: 0.8,
  brightestAtEdge: 0.17,
  dimAtEdge: 0.5,
  grain: 0.13,
} as const;

export const PRISM_LENS = defineStruct('PrismLens', [
  { name: 'inverseViewProjection', type: 'mat4x4f' },
  { name: 'camera', type: 'vec4f' },
  { name: 'sun', type: 'vec4f' },
  { name: 'menu', type: 'vec4f' },
]);

const f = (value: number): string => value.toFixed(4);

export const PRISM_WGSL = `
${PRISM_LENS.wgsl}
@group(0) @binding(0) var<uniform> lens: PrismLens;
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var sceneDepth: texture_depth_2d;
@group(0) @binding(3) var bloom: texture_2d<f32>;
@group(0) @binding(4) var smoothSampler: sampler;
${COVER_WGSL}
const TURN = 6.2831853;
const GOLDEN_TURN = 2.3999632;

struct Glass {
  bend: vec2f,
  cover: f32,
  light: vec3f,
}

fn luminance(color: vec3f) -> f32 {
  return dot(color, vec3f(0.2126, 0.7152, 0.0722));
}

fn spectrum(share: f32) -> vec3f {
  let away = (vec3f(share) - vec3f(0.18, 0.5, 0.82)) / 0.24;
  return exp(-away * away);
}

fn chance(seed: f32) -> f32 {
  return fract(sin(seed * 127.1 + 3.7) * 43758.5453);
}

fn speckle(pixel: vec2f) -> f32 {
  let mixed = fract(vec3f(pixel.xyx + lens.menu.z * 17.31) * 0.1031);
  let folded = mixed + dot(mixed, mixed.yzx + 33.33);
  return fract((folded.x + folded.y) * folded.z);
}

fn rippled(x: f32, seed: f32) -> f32 {
  let cell = floor(x);
  let part = x - cell;
  return mix(chance(cell + seed), chance(cell + 1.0 + seed), part * part * (3.0 - 2.0 * part));
}

fn turnedBy(point: vec2f, angle: f32) -> vec2f {
  let c = cos(angle);
  let s = sin(angle);
  return vec2f(c * point.x + s * point.y, c * point.y - s * point.x);
}

fn paneCover(at: vec2f, half: vec2f, softness: f32) -> f32 {
  let outside = abs(at) - half;
  return smoothstep(softness, -softness, outside.x) * smoothstep(softness, -softness, outside.y);
}

fn glassAt(uv: vec2f, aspect: f32, seconds: f32) -> Glass {
  let wide = vec2f(aspect, 1.0);
  var glass = Glass(vec2f(0.0), 0.0, vec3f(0.0));
  for (var index = 0; index < ${PRISM.panes}; index++) {
    let seed = f32(index) * 7.0;
    let near = chance(seed + 1.0);
    let pace = 0.5 + near;
    let start = vec2f(chance(seed + 2.0), chance(seed + 3.0));
    let sway = vec2f(sin(seconds * 0.23 * pace + seed), 0.0) * 0.02;
    let middle = fract(start + vec2f(${f(PRISM.paneDrift[0])}, ${f(PRISM.paneDrift[1])}) * seconds * pace) * 1.3 - 0.15 + sway;
    let angle = chance(seed + 4.0) * TURN + seconds * (chance(seed + 5.0) - 0.5) * 0.3;
    let tumble = 0.4 + 0.6 * abs(cos(seconds * 0.17 * pace + seed));
    let half = mix(${f(PRISM.paneSmallest)}, ${f(PRISM.paneLargest)}, near * near) * vec2f(tumble, 0.72);
    let softness = mix(0.0025, 0.016, chance(seed + 7.0));
    let at = turnedBy((uv - middle) * wide, angle);
    if (max(abs(at.x), abs(at.y)) > ${f(PRISM.paneLargest + 0.05)}) {
      continue;
    }
    let split = vec2f(${f(PRISM.paneSplit)} * (0.6 + near), 0.0);
    let cover = vec3f(paneCover(at - split, half, softness), paneCover(at, half, softness), paneCover(at + split, half, softness));
    let across = at.x / half.x * 0.5 + 0.5;
    let isSmear = chance(seed + 6.0) > ${f(PRISM.smearFrom)};
    let clear = cover * (0.45 + 0.55 * smoothstep(-1.0, 1.0, at.y / half.y));
    let smear = spectrum(across) * cover.g * 1.3;
    glass.light += select(clear * vec3f(1.0, 0.95, 0.88), smear, isSmear);
    glass.bend -= turnedBy(at, -angle) / wide * cover.g * ${f(PRISM.paneBend)};
    glass.cover = max(glass.cover, cover.g);
  }
  return glass;
}

fn beamsAt(uv: vec2f, aspect: f32, seconds: f32) -> vec3f {
  let source = mix(vec2f(0.74, -0.35), lens.sun.xy, lens.sun.z);
  let away = (uv - source) * vec2f(aspect, 1.0);
  let angle = atan2(away.x, away.y);
  var beams = vec3f(0.0);
  for (var channel = 0; channel < 3; channel++) {
    let turned = angle + f32(channel - 1) * ${f(PRISM.beamSplit)};
    let broad = rippled(turned * 7.0 + seconds * 0.03, 11.0);
    let fine = rippled(turned * 23.0 - seconds * 0.05, 5.0);
    beams[channel] = smoothstep(0.55, 1.0, broad * 0.8 + fine * 0.35);
  }
  return beams * exp(-length(away) * 1.1) * vec3f(1.0, 0.93, 0.82);
}

fn rainbowOn(pixel: vec2i, uv: vec2f, seconds: f32) -> vec3f {
  let depth = textureLoad(sceneDepth, pixel, 0);
  if (depth <= 0.0) {
    return vec3f(0.0);
  }
  let clip = lens.inverseViewProjection * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, depth, 1.0);
  let world = clip.xyz / clip.w;
  let distant = 1.0 - smoothstep(0.35, 1.0, length(world - lens.camera.xyz) / ${f(PRISM.rainbowReach)});
  let at = world / ${f(PRISM.rainbowMetres)};
  let waved = at + 0.35 * sin(at.yzx * 1.7 + vec3f(seconds * 0.11, seconds * 0.07, 0.0));
  let lane = fract(dot(waved, vec3f(0.55, 0.35, 0.76)));
  let patchwork = smoothstep(0.1, 0.8, sin(dot(waved, vec3f(-0.9, 1.1, 0.5)) * 1.3) * sin(dot(waved, vec3f(1.2, 0.4, -0.8)) * 0.9 + 1.0));
  let edge = smoothstep(0.0, 0.08, lane) * smoothstep(0.42, 0.3, lane);
  return spectrum(lane / 0.42) * edge * patchwork * distant;
}

fn ghostsAt(uv: vec2f) -> vec3f {
  var ghosts = vec3f(0.0);
  for (var index = 0; index < 6; index++) {
    let share = (f32(index) + 0.5) / 6.0;
    let mirrored = vec2f(0.5) - (uv - 0.5) * mix(0.62, 0.86, share);
    ghosts += textureSampleLevel(bloom, smoothSampler, mirrored, 0.0).rgb * spectrum(share);
  }
  return ghosts;
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  let uv = clip.xy / size;
  let aspect = size.x / size.y;
  let open = lens.menu.x;
  let seconds = lens.menu.y;
  let here = textureLoad(picture, vec2i(clip.xy), 0);
  let outward = uv - 0.5;
  let edge = smoothstep(0.12, 0.62, length(outward));
  let glass = glassAt(uv, aspect, seconds);
  let split = (mix(${f(PRISM.splitAtMiddle)}, ${f(PRISM.splitAtEdge)}, edge) + glass.cover * 0.02) * open;
  let blur = mix(${f(PRISM.blurAtMiddle)}, ${f(PRISM.blurAtEdge)}, edge) * open;
  let along = normalize(outward + vec2f(1e-4, 0.0));
  let seenAt = uv + glass.bend * open;
  let start = speckle(clip.xy);
  var gathered = vec3f(0.0);
  var weights = vec3f(0.0);
  for (var index = 0; index < ${PRISM.samples}; index++) {
    let share = (f32(index) + start) / ${f(PRISM.samples)};
    let around = f32(index) * GOLDEN_TURN + start * TURN;
    let spread = vec2f(cos(around) / aspect, sin(around)) * sqrt(share) * blur;
    let weight = spectrum(share);
    gathered += textureSampleLevel(picture, smoothSampler, seenAt + along * (share - 0.5) * split + spread, 0.0).rgb * weight;
    weights += weight;
  }
  let world = gathered / weights;
  let ambient = max(luminance(textureSampleLevel(picture, smoothSampler, vec2f(0.5), 0.0).rgb), 0.0) * 0.25 + ${f(PRISM.leastLight)};
  let painted = world * (1.0 + rainbowOn(vec2i(clip.xy), uv, seconds) * ${f(PRISM.rainbowStrength)});
  let added = glass.light * ${f(PRISM.paneLight)} * (ambient + luminance(world) * 0.8) + beamsAt(uv, aspect, seconds) * ${f(PRISM.beamStrength)} * (ambient + 0.35) + ghostsAt(uv) * ${f(PRISM.ghostStrength)};
  let lit = mix(here.rgb, painted + added, smoothstep(0.0, 0.35, open));
  let underType = max(edge, max(smoothstep(0.42, 0.2, uv.x), smoothstep(0.5, 0.72, uv.y) * 0.9)) * open;
  let dimmed = lit * mix(1.0, ${f(PRISM.dimAtEdge)}, underType);
  let brightest = mix(${f(PRISM.brightestAtMiddle)}, ${f(PRISM.brightestAtEdge)}, underType);
  let over = luminance(dimmed) * ${f(FINISH.exposure)} / brightest;
  let held = mix(lit, dimmed / sqrt(1.0 + over * over), open);
  let speck = 1.0 + (speckle(clip.yx + 71.0) - 0.5) * ${f(PRISM.grain)} * open;
  return vec4f(held * speck, here.a);
}
`;
