/** @central The finish: what happens once to the whole picture after every surface, sky and portal is in it. Settle it across frames, gather the glow of its brightest parts, draw shafts from the sun, let the eye adapt, then grade it for the screen. Under a high sun and an open sky the glow is stronger and starts just above the light around it, so highlights shine and shade stays clean. FINISH holds every number that decides the look. */
import { SPEED_BLUR, SPEED_BLUR_WGSL } from '../../techniques/index.ts';
import { defineStruct } from '../struct-layout.ts';
import { FLARE, FLARE_WGSL } from './flare.wgsl.ts';
import { TREE_FLARE_WGSL } from './tree-flare.wgsl.ts';
import { COVER_WGSL, INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { VOID_MARK_WGSL } from './void-figure.wgsl.ts';

export const FINISH = {
  exposure: 0.42,
  historyShare: 0.9,
  historySpread: 1.1,
  quickKeeps: 0.12,
  bloomLevels: 6,
  bloomFrom: 1.05,
  bloomKnee: 0.5,
  bloomBrightest: 12,
  bloomStrength: 0.055,
  bloomSpread: 0.8,
  emberBloomStrength: 0.22,
  noonSun: [0.35, 0.75],
  noonFadesDownMetres: 3,
  noonBloomStrength: 1.1,
  noonShadeKeeps: 0.3,
  noonBloomFrom: 1.6,
  noonBloomLimits: [0.3, 1.6],
  emberVignette: 0.5,
  emberGrain: 0.03,
  shaftDownscale: 4,
  shaftSteps: 28,
  shaftReach: 0.85,
  shaftFrom: 0.9,
  shaftStrength: 0.35,
  shaftWidth: 0.55,
  eyeKey: 0.19,
  eyeShare: 0.45,
  eyeDarkest: 0.62,
  eyeBrightest: 1.35,
  eyeAtNight: 1,
  eyeRate: 1.4,
  sharpen: 0.22,
  hueKept: 0.55,
  meadowLightTint: [1.05, 1.005, 0.925],
  meadowBelowMetres: [12, 40],
  meadowSun: [0.02, 0.25],
  softBetweenMetres: { day: [22, 110], night: [4, 40] },
  softestShare: 0.0021,
  softTaps: 10,
  haze: { from: 9, thickens: 85, most: 0.36, sky: 0.08, light: 0.8, warm: [1.5, 1.0, 0.52], cool: [0.72, 0.9, 1.25], towardSun: 1.5, sunWide: 2.4 },
  grain: 0.012,
  heartLight: [70, 66, 72],
} as const;

export const FINISH_LENS = defineStruct('FinishLens', [
  { name: 'inverseViewProjection', type: 'mat4x4f' },
  { name: 'previousViewProjection', type: 'mat4x4f' },
  { name: 'camera', type: 'vec4f' },
  { name: 'sun', type: 'vec4f' },
  { name: 'eye', type: 'vec4f' },
  { name: 'tree', type: 'vec4f' },
  { name: 'meadow', type: 'vec4f' },
  { name: 'haze', type: 'vec4f' },
  { name: 'cleared', type: 'vec4f' },
  { name: 'filmShadows', type: 'vec4f' },
  { name: 'filmLights', type: 'vec4f' },
]);

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;

const LUMINANCE_WGSL = `
fn luminance(color: vec3f) -> f32 {
  return dot(color, vec3f(0.2126, 0.7152, 0.0722));
}
`;

const WAS_AT_WGSL = `
fn wasAt(ndc: vec2f, depth: f32) -> vec2f {
  let far = lens.inverseViewProjection * vec4f(ndc, max(depth, 1e-4), 1.0);
  let world = far.xyz / far.w;
  let point = select(vec4f(world - lens.camera.xyz, 0.0), vec4f(world, 1.0), depth > 0.0);
  let clip = lens.previousViewProjection * point;
  return clip.xy / max(clip.w, 1e-6) * vec2f(0.5, -0.5) + 0.5;
}
`;

const LENS_WGSL = `
${FINISH_LENS.wgsl}
@group(0) @binding(0) var<uniform> lens: FinishLens;
`;

export const SETTLE_WGSL = `
${LENS_WGSL}
@group(0) @binding(1) var sceneDepth: texture_depth_2d;
@group(0) @binding(2) var picture: texture_2d<f32>;
@group(0) @binding(3) var history: texture_2d<f32>;
@group(0) @binding(4) var smoothSampler: sampler;
${COVER_WGSL}
${LUMINANCE_WGSL}
fn toBrightnessAndTint(c: vec3f) -> vec3f {
  return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25)));
}

fn fromBrightnessAndTint(c: vec3f) -> vec3f {
  return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z);
}

fn squeezed(c: vec3f) -> vec3f {
  return c / (1.0 + luminance(c));
}

fn released(c: vec3f) -> vec3f {
  return c / max(1.0 - luminance(c), 1e-3);
}

${WAS_AT_WGSL}
fn historyAt(uv: vec2f) -> vec4f {
  let size = vec2f(textureDimensions(history));
  let place = uv * size;
  let centre = floor(place - 0.5) + 0.5;
  let t = place - centre;
  let before = t * (-0.5 + t * (1.0 - 0.5 * t));
  let here = 1.0 + t * t * (-2.5 + 1.5 * t);
  let next = t * (0.5 + t * (2.0 - 1.5 * t));
  let after = t * t * (-0.5 + 0.5 * t);
  let middle = here + next;
  let shifted = (centre + next / middle) / size;
  let first = (centre - 1.0) / size;
  let last = (centre + 2.0) / size;
  let core = textureSampleLevel(history, smoothSampler, shifted, 0.0);
  let left = textureSampleLevel(history, smoothSampler, vec2f(first.x, shifted.y), 0.0);
  let right = textureSampleLevel(history, smoothSampler, vec2f(last.x, shifted.y), 0.0);
  let above = textureSampleLevel(history, smoothSampler, vec2f(shifted.x, first.y), 0.0);
  let below = textureSampleLevel(history, smoothSampler, vec2f(shifted.x, last.y), 0.0);
  let gathered = core * middle.x * middle.y + left * before.x * middle.y + right * after.x * middle.y + above * middle.x * before.y + below * middle.x * after.y;
  let total = middle.x * middle.y + before.x * middle.y + after.x * middle.y + middle.x * before.y + middle.x * after.y;
  let darkest = min(core, min(min(left, right), min(above, below)));
  let brightest = max(core, max(max(left, right), max(above, below)));
  return clamp(gathered / total, darkest, brightest);
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(clip.xy);
  let extent = vec2i(textureDimensions(picture)) - vec2i(1);
  let now = textureLoad(picture, pixel, 0);
  var nearest = 0.0;
  var quick = 0.0;
  var leastMark = 1.0;
  var mostMark = -1.0;
  var mean = vec3f(0.0);
  var square = vec3f(0.0);
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let at = clamp(pixel + vec2i(x, y), vec2i(0), extent);
      nearest = max(nearest, textureLoad(sceneDepth, at, 0));
      let seen = textureLoad(picture, at, 0);
      quick = max(quick, seen.a - 1.0);
      leastMark = min(leastMark, seen.a);
      mostMark = max(mostMark, min(seen.a, 1.0));
      let c = toBrightnessAndTint(squeezed(seen.rgb));
      mean += c;
      square += c * c;
    }
  }
  mean /= 9.0;
  let spread = sqrt(max(square / 9.0 - mean * mean, vec3f(0.0))) * ${f(FINISH.historySpread)};
  let ndc = clip.xy / vec2f(textureDimensions(picture)) * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
  let was = wasAt(ndc, nearest);
  if (lens.camera.w <= 0.0 || any(was < vec2f(0.0)) || any(was > vec2f(1.0))) {
    return vec4f(now.rgb, min(now.a, 1.0));
  }
  let past = historyAt(was);
  let share = lens.camera.w * mix(1.0, ${f(FINISH.quickKeeps)}, clamp(quick, 0.0, 1.0)) * step(quick, 1.5);
  let crossesBlackness = leastMark < -0.5 && mostMark > 0.5;
  let offset = toBrightnessAndTint(squeezed(past.rgb)) - mean;
  let excess = abs(offset) / max(spread, vec3f(1e-4));
  let believable = mean + offset / max(1.0, max(excess.x, max(excess.y, excess.z)));
  let kept = mix(toBrightnessAndTint(squeezed(now.rgb)), believable, share);
  return vec4f(released(max(fromBrightnessAndTint(kept), vec3f(0.0))), mix(min(now.a, 1.0), clamp(past.a, leastMark, mostMark), select(share, 0.0, crossesBlackness)));
}
`;

const GATHER_WGSL = `
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var smoothSampler: sampler;
${COVER_WGSL}
${LUMINANCE_WGSL}
`;

export function bloomGatherWgsl(first: boolean): string {
  return `
${first ? `${FINISH_LENS.wgsl}
@group(0) @binding(2) var<uniform> lens: FinishLens;
@group(0) @binding(3) var eyeBefore: texture_2d<f32>;` : ''}
${GATHER_WGSL}
fn bright(uv: vec2f) -> vec3f {
  let sampled = textureSampleLevel(source, smoothSampler, uv, 0.0);
  ${first ? `let color = min(sampled.rgb, vec3f(${f(FINISH.bloomBrightest)}));
  let level = luminance(color) * ${f(FINISH.exposure)};
  let around = textureLoad(eyeBefore, vec2i(0), 0).g;
  let bloomFrom = mix(${f(FINISH.bloomFrom)}, clamp(around * ${f(FINISH.noonBloomFrom)}, ${FINISH.noonBloomLimits.map(f).join(', ')}), lens.eye.w);
  let knee = bloomFrom * ${f(FINISH.bloomKnee / FINISH.bloomFrom)};
  let over = max(level - bloomFrom + knee, 0.0);
  let share = min(over * over / (4.0 * knee), max(level - bloomFrom, 0.0) + knee) / max(level, 1e-4);
  return color * min(share, 1.0) / (1.0 + level * mix(0.25, 1.0 / max(around, 0.05), lens.eye.w));` : 'return sampled.rgb;'}
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let texel = 1.0 / vec2f(textureDimensions(source));
  let uv = clip.xy * 2.0 * texel;
  let centre = bright(uv) * 0.125;
  let inner = bright(uv + texel * vec2f(-1.0, -1.0)) + bright(uv + texel * vec2f(1.0, -1.0)) + bright(uv + texel * vec2f(-1.0, 1.0)) + bright(uv + texel * vec2f(1.0, 1.0));
  let sides = bright(uv + texel * vec2f(-2.0, 0.0)) + bright(uv + texel * vec2f(2.0, 0.0)) + bright(uv + texel * vec2f(0.0, -2.0)) + bright(uv + texel * vec2f(0.0, 2.0));
  let corners = bright(uv + texel * vec2f(-2.0, -2.0)) + bright(uv + texel * vec2f(2.0, -2.0)) + bright(uv + texel * vec2f(-2.0, 2.0)) + bright(uv + texel * vec2f(2.0, 2.0));
  return vec4f(centre + inner * 0.125 + sides * 0.0625 + corners * 0.03125, 1.0);
}
`;
}

export const BLOOM_SPREAD_WGSL = `
${GATHER_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let texel = 1.0 / vec2f(textureDimensions(source));
  let uv = clip.xy * 0.5 * texel;
  var sum = vec3f(0.0);
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let weight = f32((2 - abs(x)) * (2 - abs(y))) / 16.0;
      sum += textureSampleLevel(source, smoothSampler, uv + texel * vec2f(f32(x), f32(y)), 0.0).rgb * weight;
    }
  }
  return vec4f(sum * ${f(FINISH.bloomSpread)}, 1.0);
}
`;

export const SHAFT_POOL_WGSL = `
${GATHER_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let texel = 1.0 / vec2f(textureDimensions(source));
  var sum = vec3f(0.0);
  for (var y = -2; y <= 2; y++) {
    for (var x = -2; x <= 2; x++) {
      sum += textureSampleLevel(source, smoothSampler, (clip.xy + vec2f(f32(x), f32(y)) * 1.5) * texel, 0.0).rgb;
    }
  }
  return vec4f(sum / 25.0, 1.0);
}
`;

export const SHAFTS_WGSL = `
${LENS_WGSL}
@group(0) @binding(1) var sceneDepth: texture_depth_2d;
@group(0) @binding(2) var picture: texture_2d<f32>;
${COVER_WGSL}
${LUMINANCE_WGSL}
${INTERLEAVED_WGSL}
${FLARE_WGSL}
${TREE_FLARE_WGSL}
fn openSky(uv: vec2f) -> vec3f {
  let size = vec2f(textureDimensions(picture));
  if (any(uv < vec2f(0.0)) || any(uv >= vec2f(1.0))) {
    return vec3f(0.0);
  }
  let pixel = vec2i(uv * size);
  if (textureLoad(sceneDepth, pixel, 0) > 0.0) {
    return vec3f(0.0);
  }
  let color = min(textureLoad(picture, pixel, 0).rgb, vec3f(${f(FINISH.bloomBrightest)}));
  return color * smoothstep(${f(FINISH.shaftFrom * 0.5)}, ${f(FINISH.shaftFrom * 2)}, luminance(color) * ${f(FINISH.exposure)} * 2.0);
}

fn sunInTheClear(aspect: f32) -> f32 {
  var seen = 0.0;
  for (var i = 0; i < ${FLARE.discPoints}; i++) {
    let turn = f32(i) * 2.399963;
    let reach = ${f(FLARE.discRadius)} * sqrt((f32(i) + 0.5) / ${f(FLARE.discPoints)});
    seen += flareShown(luminance(openSky(lens.sun.xy + reach * vec2f(cos(turn) / aspect, sin(turn)))));
  }
  return seen / ${f(FLARE.discPoints)};
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  let uv = clip.xy * ${FINISH.shaftDownscale}.0 / size;
  let tree = treeFlare(uv, lens.tree, size.x / size.y);
  if (lens.sun.z <= 0.0) {
    return vec4f(tree, 1.0);
  }
  let toSun = (lens.sun.xy - uv) * ${f(FINISH.shaftReach)};
  let start = interleaved(clip.xy, lens.sun.w);
  var gathered = vec3f(0.0);
  for (var i = 0; i < ${FINISH.shaftSteps}; i++) {
    let share = (f32(i) + start) / ${FINISH.shaftSteps}.0;
    gathered += openSky(uv + toSun * share) * (0.4 + 0.6 * share);
  }
  let aside = length((lens.sun.xy - uv) * vec2f(size.x / size.y, 1.0)) / ${f(FINISH.shaftWidth)};
  let flare = flareLight(uv, lens.sun.xy, size.x / size.y) * sunInTheClear(size.x / size.y);
  return vec4f((gathered / ${FINISH.shaftSteps}.0 * exp(-aside * aside) * ${f(FINISH.shaftStrength)} + flare) * lens.sun.z + tree, 1.0);
}
`;

export const EYE_WGSL = `
${LENS_WGSL}
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var eyeBefore: texture_2d<f32>;
${COVER_WGSL}
${LUMINANCE_WGSL}
const COLUMNS = 24;
const ROWS = 14;

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  var total = 0.0;
  var weights = 1e-4;
  for (var row = 0; row < ROWS; row++) {
    for (var column = 0; column < COLUMNS; column++) {
      let uv = (vec2f(f32(column), f32(row)) + 0.5) / vec2f(f32(COLUMNS), f32(ROWS));
      let seen = textureLoad(picture, vec2i(uv * size), 0);
      let weight = min(abs(seen.a), 1.0) * (1.0 - 0.7 * length(uv - 0.5));
      total += log2(max(luminance(seen.rgb) * ${f(FINISH.exposure)}, 1e-4)) * weight;
      weights += weight;
    }
  }
  let around = exp2(total / weights);
  let wanted = clamp(pow(max(${f(FINISH.eyeKey)} / around, 0.0), ${f(FINISH.eyeShare)}), ${f(FINISH.eyeDarkest)}, mix(${f(FINISH.eyeBrightest)}, ${f(FINISH.eyeAtNight)}, lens.haze.w));
  let before = textureLoad(eyeBefore, vec2i(0), 0).rg;
  return vec4f(mix(vec2f(wanted, around), before, lens.eye.x), 0.0, 1.0);
}
`;

export const GRADE_WGSL = `
${LENS_WGSL}
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var bloom: texture_2d<f32>;
@group(0) @binding(3) var shafts: texture_2d<f32>;
@group(0) @binding(4) var eye: texture_2d<f32>;
@group(0) @binding(5) var smoothSampler: sampler;
@group(0) @binding(6) var sceneDepth: texture_depth_2d;
${COVER_WGSL}
${LUMINANCE_WGSL}
${INTERLEAVED_WGSL}
${VOID_MARK_WGSL}
fn filmic(x: vec3f) -> vec3f {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}

fn toned(color: vec3f) -> vec3f {
  let each = filmic(color);
  let peak = max(color.r, max(color.g, max(color.b, 1e-5)));
  let together = color / peak * filmic(vec3f(peak)).r;
  let pale = mix(together, vec3f(filmic(vec3f(peak)).r), smoothstep(2.0, 14.0, peak));
  return mix(each, pale, ${f(FINISH.hueKept)});
}

fn sharpened(pixel: vec2i, centre: vec3f) -> vec3f {
  let extent = vec2i(textureDimensions(picture)) - vec2i(1);
  let left = textureLoad(picture, clamp(pixel - vec2i(1, 0), vec2i(0), extent), 0).rgb;
  let right = textureLoad(picture, clamp(pixel + vec2i(1, 0), vec2i(0), extent), 0).rgb;
  let above = textureLoad(picture, clamp(pixel - vec2i(0, 1), vec2i(0), extent), 0).rgb;
  let below = textureLoad(picture, clamp(pixel + vec2i(0, 1), vec2i(0), extent), 0).rgb;
  let crisp = centre + (centre * 4.0 - left - right - above - below) * ${f(FINISH.sharpen)};
  return clamp(crisp, min(centre, min(min(left, right), min(above, below))), max(centre, max(max(left, right), max(above, below))));
}

fn placeAt(uv: vec2f, depth: f32) -> vec3f {
  let far = lens.inverseViewProjection * vec4f(uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), depth, 1.0);
  return far.xyz / far.w;
}

fn metresTo(uv: vec2f, depth: f32) -> f32 {
  return distance(placeAt(uv, depth), lens.camera.xyz);
}

fn softness(metres: f32) -> f32 {
  return smoothstep(lens.meadow.z, lens.meadow.w, metres);
}

fn hazed(pixel: vec2i, uv: vec2f, seen: vec3f, around: f32) -> vec3f {
  if (lens.haze.x <= 0.0) {
    return seen;
  }
  let depth = textureLoad(sceneDepth, pixel, 0);
  var thick = ${f(FINISH.haze.sky)};
  if (depth > 0.0) {
    let place = placeAt(uv, depth);
    let overStone = ${f(FINISH.haze.most)} * (1.0 - exp(-max(distance(place, lens.camera.xyz) - ${f(FINISH.haze.from)}, 0.0) / ${f(FINISH.haze.thickens)}));
    thick = mix(overStone, thick, lens.cleared.z * (1.0 - smoothstep(lens.cleared.x, lens.cleared.y, length(place))));
  }
  let sunward = lens.sun.z * exp(-${f(FINISH.haze.sunWide)} * distance(uv, lens.sun.xy)) * lens.meadow.y;
  let light = around / ${f(FINISH.exposure)} * ${f(FINISH.haze.light)} * mix(${rgb(FINISH.haze.cool)}, ${rgb(FINISH.haze.warm)}, lens.meadow.y);
  return mix(seen, light * (1.0 + ${f(FINISH.haze.towardSun)} * sunward), min(thick * (1.0 + sunward), 0.9) * lens.haze.x);
}

fn throughLens(pixel: vec2i, uv: vec2f, size: vec2f, centre: vec3f) -> vec3f {
  let crisp = sharpened(pixel, centre);
  let depth = textureLoad(sceneDepth, pixel, 0);
  if (lens.meadow.x <= 0.0 || depth <= 0.0) {
    return crisp;
  }
  let metres = metresTo(uv, depth);
  let soft = softness(metres) * lens.meadow.x;
  let reach = soft * ${f(FINISH.softestShare)} * size.y;
  if (reach < 0.3) {
    return crisp;
  }
  let extent = vec2i(size) - vec2i(1);
  var sum = centre;
  var weights = 1.0;
  for (var tap = 1; tap <= ${FINISH.softTaps}; tap++) {
    let turn = f32(tap) * 2.399963;
    let aside = vec2f(cos(turn), sin(turn)) * reach * sqrt(f32(tap) / ${f(FINISH.softTaps)});
    let place = clamp(vec2i(uv * size + aside), vec2i(0), extent);
    let beside = textureLoad(sceneDepth, place, 0);
    let near = select(metres * depth / max(beside, 1e-6), lens.meadow.w, beside <= 0.0);
    let weight = softness(near) * lens.meadow.x / max(soft, 1e-3);
    sum += textureLoad(picture, place, 0).rgb * min(weight, 1.0);
    weights += min(weight, 1.0);
  }
  return mix(crisp, sum / weights, clamp(reach - 0.3, 0.0, 1.0));
}

${WAS_AT_WGSL}
${SPEED_BLUR_WGSL}
fn streaked(uv: vec2f, at: vec2f, size: vec2f, still: vec3f) -> vec3f {
  if (lens.haze.y <= 0.0) {
    return still;
  }
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let depth = textureLoad(sceneDepth, vec2i(at), 0);
  let metres = select(1e6, metresTo(uv, depth), depth > 0.0);
  let streak = streakOf(uv - wasAt(ndc, depth), lens.haze.y, metres, lens.haze.z);
  if (length(streak * size) < 1.0) {
    return still;
  }
  let extent = vec2i(size) - vec2i(1);
  let offset = interleaved(at, lens.sun.w) - 0.5;
  var sum = still;
  var weights = 1.0;
  for (var tap = 0; tap < ${SPEED_BLUR.taps}; tap++) {
    let along = (f32(tap) + 0.5 + offset) / ${f(SPEED_BLUR.taps)} - 0.5;
    let beside = uv + streak * along;
    let place = clamp(vec2i(beside * size), vec2i(0), extent);
    let there = textureLoad(sceneDepth, place, 0);
    let weight = select(1.0, slidesPast(metresTo(beside, there)), there > 0.0);
    sum += textureLoad(picture, place, 0).rgb * weight;
    weights += weight;
  }
  return sum / weights;
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  let uv = clip.xy / size;
  let here = textureLoad(picture, vec2i(clip.xy), 0);
  let seen = streaked(uv, clip.xy, size, throughLens(vec2i(clip.xy), uv, size, here.rgb));
  let glow = textureSampleLevel(bloom, smoothSampler, uv, 0.0).rgb * mix(mix(${f(FINISH.bloomStrength)}, ${f(FINISH.emberBloomStrength)}, lens.eye.y), ${f(FINISH.noonBloomStrength)}, lens.eye.w) + textureSampleLevel(shafts, smoothSampler, uv, 0.0).rgb;
  let adapted = textureLoad(eye, vec2i(0), 0).rg;
  let lifted = mix(${f(FINISH.noonShadeKeeps)}, 1.0, min(luminance(here.rgb) * ${f(FINISH.exposure)} / max(adapted.g, 1e-4), 1.0));
  let light = mix(seen, hazed(vec2i(clip.xy), uv, seen, adapted.g), paintsOver(here.a)) + glow * max(here.a, 0.0) * paintsOver(here.a) * mix(1.0, lifted, lens.eye.w);
  let swallowed = light * (1.0 + 24.0 * lens.eye.z * lens.eye.z) + ${rgb(FINISH.heartLight)} * lens.eye.z * lens.eye.z;
  let mapped = toned(swallowed * ${f(FINISH.exposure)} * adapted.r);
  let level = luminance(mapped);
  let tint = mix(lens.filmShadows.rgb, mix(lens.filmLights.rgb, ${rgb(FINISH.meadowLightTint)}, lens.meadow.y), smoothstep(0.0, 0.7, level));
  let graded = max(mix(vec3f(level), mapped, lens.filmShadows.w), vec3f(0.0)) * tint;
  let corner = (uv - 0.5) * vec2f(1.0, 0.85);
  let shaded = graded * (1.0 - mix(lens.filmLights.w, ${f(FINISH.emberVignette)}, lens.eye.y) * smoothstep(0.1, 0.55, dot(corner, corner) * 2.0));
  let speck = (interleaved(clip.xy, lens.sun.w) - 0.5) * mix(${f(FINISH.grain)}, ${f(FINISH.emberGrain)}, lens.eye.y);
  return vec4f(pow(clamp(shaded, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)) + speck, 1.0);
}
`;
