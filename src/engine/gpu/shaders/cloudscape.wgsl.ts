/** @central How the towering clouds of a cloudscape look. `cloudscapeLightWgsl` walks from every spot of the cloud shell towards the sun and towards the open sky, and keeps how much of each arrives beside how deep the spot lies in a cloud. `cloudscapeWgsl` then walks along the view: it steps over clear air by its measured width, curls the edge with noise, and lights each step from one reading of the shell. Light that was scattered many times is told by a few octaves, each dimmer, less aimed and further reaching than the last (Wrenninge 2013); each step is added up exactly, whatever its length (Hillaire 2016). The colours of the shaded sides are not worked out: they are taken from the sky across from the sun, over it and beside it. CLOUDSCAPE_LOOK holds every knob. `cloudscapeFarWgsl` is the cheap walk for the lands that see the same clouds from far off: it leaps over clear air, swells the heaps with folds that need no picture, and shades them from one look towards the sun, coloured by the lights handed in, asking nothing of the rest of the shader but the frame. */
import { CLOUD_SHELL, type Cloudscape } from '../../world/cloudscape.ts';
import { EVENING_SKY } from '../../world/evening-sky.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { standaloneWgsl } from './standalone.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

const TEXELS_APART = CLOUD_SHELL.across - 1;

export const CLOUDSCAPE_LOOK = {
  steps: 88,
  finestStep: 1.3,
  stepGrows: 0.008,
  curlTile: 46,
  curlMetres: 11,
  curlsFadeFrom: 260,
  curlsGoneBy: 900,
  wispTile: 12.7,
  wispMetres: 4.2,
  wispsGoneBy: 110,
  softMetres: 2.4,
  sunSteps: 7,
  firstSunStep: 2.5,
  sunStepGrows: 1.6,
  skySteps: 4,
  firstSkyStep: 5,
  skyStepGrows: 1.9,
  keptThickness: 0.14,
  nearShade: 4.5,
  forward: 0.72,
  back: -0.22,
  backShare: 0.42,
  octaves: 3,
  octaveReach: 0.3,
  octaveLight: 0.42,
  octaveAim: 0.55,
  sunGain: 5.8,
  skyGain: 0.24,
  creviceMetres: 3.4,
  creviceDarkens: 0.75,
  underReaches: 0.45,
  besideShare: 0.35,
  sunColourFrom: 0.85,
  airMetres: 1100,
  far: { steps: 30, leap: 62, finest: 12, edge: 10, airMetres: 5200, billows: [{ tile: 170, metres: 26 }, { tile: 61, metres: 8 }], swells: 9, creviceDarkens: 0.45, underDims: 0.6, shades: 40 },
} as const;

const L = CLOUDSCAPE_LOOK;

const shellWgsl = ({ bottom, top }: Cloudscape, radius: number): string => `
const CLOUD_BOTTOM = ${f(radius + bottom)};
const CLOUD_TOP = ${f(radius + top)};

fn shellPlace(p: vec3f) -> vec3f {
  let away = length(p);
  let n = p / (abs(p.x) + abs(p.y) + abs(p.z));
  let turned = (1.0 - abs(n.yx)) * select(vec2f(-1.0), vec2f(1.0), n.xy >= vec2f(0.0));
  let flat = select(turned, n.xy, n.z >= 0.0);
  let uv = ((flat * 0.5 + 0.5) * ${f(TEXELS_APART)} + 0.5) / ${f(CLOUD_SHELL.across)};
  return vec3f(uv, (away - CLOUD_BOTTOM) / (CLOUD_TOP - CLOUD_BOTTOM));
}

fn depthKept(kept: f32) -> f32 {
  let side = kept * 2.0 - 1.0;
  return select(-side * side * ${f(CLOUD_SHELL.clearMetres)}, side * ${f(CLOUD_SHELL.insideMetres)}, side >= 0.0);
}
`;

const DRIFT_WGSL = `
struct Drift {
  axis: vec3f,
  turn: vec2f,
}

fn driftOf(clouds: vec3f) -> Drift {
  let metres = length(clouds) / 0.0045;
  let axis = normalize(cross(vec3f(0.0, 1.0, 0.0), select(vec3f(1.0, 0.0, 0.0), clouds, metres > 0.0)));
  let angle = -metres / CLOUD_BOTTOM;
  return Drift(axis, vec2f(cos(angle), sin(angle)));
}

fn amongClouds(v: vec3f, drift: Drift) -> vec3f {
  return v * drift.turn.x + cross(drift.axis, v) * drift.turn.y + drift.axis * dot(drift.axis, v) * (1.0 - drift.turn.x);
}
`;

const thicknessWgsl = ({ thickness }: Cloudscape): string => `
fn thicknessAt(depth: f32) -> f32 {
  return ${f(thickness)} * smoothstep(0.0, ${f(L.softMetres)}, depth);
}
`;

const walkWgsl = (name: string, steps: number, first: number, grows: number): string => `
fn ${name}(spot: vec3f, toward: vec3f) -> f32 {
  var metres = ${f(first)};
  var travelled = 0.0;
  var thickness = 0.0;
  for (var i = 0; i < ${steps}; i++) {
    let place = shellPlace(spot + toward * (travelled + metres * 0.5));
    if (place.z > 1.0 || place.z < 0.0) {
      break;
    }
    thickness += thicknessAt(depthKept(textureSampleLevel(cloudDepth, shellSampler, place, 0.0).r)) * metres;
    travelled += metres;
    metres *= ${f(grows)};
  }
  return thickness;
}
`;

export const CLOUD_WORKGROUP = 8;

export function cloudscapeLightWgsl(clouds: Cloudscape, radius: number): string {
  return `
struct Lighting {
  sun: vec4f,
  clouds: vec4f,
  layers: vec4u,
}
@group(0) @binding(0) var<uniform> lighting: Lighting;
@group(0) @binding(1) var cloudDepth: texture_3d<f32>;
@group(0) @binding(2) var shellSampler: sampler;
@group(0) @binding(3) var cloudShell: texture_storage_3d<rgba8unorm, write>;
${shellWgsl(clouds, radius)}
${DRIFT_WGSL}
${thicknessWgsl(clouds)}
${walkWgsl('sunwardThickness', L.sunSteps, L.firstSunStep, L.sunStepGrows)}
${walkWgsl('skywardThickness', L.skySteps, L.firstSkyStep, L.skyStepGrows)}
fn towardCell(cell: vec2u) -> vec3f {
  let flat = vec2f(cell) / ${f(TEXELS_APART)} * 2.0 - 1.0;
  let z = 1.0 - abs(flat.x) - abs(flat.y);
  let turned = (1.0 - abs(flat.yx)) * select(vec2f(-1.0), vec2f(1.0), flat >= vec2f(0.0));
  return normalize(vec3f(select(turned, flat, z >= 0.0), z));
}

@compute @workgroup_size(${CLOUD_WORKGROUP}, ${CLOUD_WORKGROUP}, 1)
fn lightShell(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3u(id.xy, id.z + lighting.layers.x);
  let kept = textureLoad(cloudDepth, cell, 0).r;
  if (depthKept(kept) < ${f(-CLOUD_SHELL.insideMetres)}) {
    textureStore(cloudShell, cell, vec4f(kept, 1.0, 1.0, 1.0));
    return;
  }
  let up = towardCell(cell.xy);
  let p = up * mix(CLOUD_BOTTOM, CLOUD_TOP, (f32(cell.z) + 0.5) / ${f(CLOUD_SHELL.layers)});
  let sun = amongClouds(lighting.sun.xyz, driftOf(lighting.clouds.xyz));
  let reached = exp(-vec2f(sunwardThickness(p, sun), skywardThickness(p, up)) * ${f(L.keptThickness)});
  textureStore(cloudShell, cell, vec4f(kept, reached, 1.0));
}
`;
}

export const cloudscapeShadeWgsl = (clouds: Cloudscape, radius: number): string => `
@group(0) @binding(4) var cloudShell: texture_3d<f32>;
@group(0) @binding(5) var shellSampler: sampler;
${shellWgsl(clouds, radius)}
${DRIFT_WGSL}
${thicknessWgsl(clouds)}
fn cloudDensity(p: vec3f) -> f32 {
  return thicknessAt(depthKept(textureSampleLevel(cloudShell, shellSampler, shellPlace(amongClouds(p, driftOf(frame.clouds.xyz))), 0.0).r));
}
`;

export function cloudscapeWgsl(clouds: Cloudscape, { recipe: { shape } }: PlanetPlan): string {
  return `
@group(0) @binding(9) var cloudShell: texture_3d<f32>;
@group(0) @binding(10) var shellSampler: sampler;
${shellWgsl(clouds, shape.radius)}
${DRIFT_WGSL}
${thicknessWgsl(clouds)}
struct Layer {
  light: vec3f,
  transmittance: f32,
}

fn curls(p: vec3f) -> f32 {
  let s = textureSampleLevel(cloudShape, cloudSampler, p * ${f(1 / L.curlTile)}, 0.0);
  return (dot(s, vec4f(0.5, 0.27, 0.15, 0.08)) - 0.52) * ${f(L.curlMetres)};
}

fn wisps(p: vec3f, metres: f32) -> f32 {
  let near = 1.0 - metres * ${f(1 / L.wispsGoneBy)};
  if (near <= 0.0) {
    return 0.0;
  }
  return (dot(textureSampleLevel(cloudShape, cloudSampler, p.zxy * ${f(1 / L.wispTile)}, 0.0), vec4f(0.45, 0.3, 0.15, 0.1)) - 0.52) * ${f(L.wispMetres)} * near;
}

struct CloudColours {
  sunlit: vec3f,
  across: vec3f,
  beside: vec3f,
  under: vec3f,
  above: vec3f,
}

fn coloursFromSky(p: vec3f, sun: vec3f, evening: f32) -> CloudColours {
  let up = normalize(p);
  let level = normalize(sun - up * dot(sun, up));
  let day = skyAmbient(up, sun);
  let across = mix(day * 0.8, eveningSky(normalize(up * 0.24 - level), up, sun), evening);
  let beside = mix(day, eveningSky(normalize(up * 0.3 + level), up, sun), evening);
  let under = mix(day * 0.6, eveningSky(normalize(up * 0.03 - level), up, sun), evening);
  let above = mix(day * 1.3, eveningSky(up, up, sun), evening);
  return CloudColours(sunLightAt(p, sun, frame.sun.w) * mix(vec3f(1.0), ${vec3(EVENING_SKY.cloudSun)}, evening), across, beside, under, above);
}

fn scatteredSun(cosine: f32, reached: f32) -> f32 {
  var aim = 1.0;
  var strength = 1.0;
  var reach = 1.0;
  var light = 0.0;
  for (var octave = 0; octave < ${L.octaves}; octave++) {
    let phase = mix(henyeyGreenstein(cosine, ${f(L.forward)} * aim), henyeyGreenstein(cosine, ${f(L.back)} * aim), ${f(L.backShare)});
    light += strength * phase * pow(max(reached, 0.0), reach / ${f(L.keptThickness)});
    aim *= ${f(L.octaveAim)};
    strength *= ${f(L.octaveLight)};
    reach *= ${f(L.octaveReach)};
  }
  return light;
}

fn marchCloudscape(origin: vec3f, direction: vec3f, limit: f32, sun: vec3f, behind: vec3f, jitter: f32) -> Layer {
  let outer = raySphere(origin, direction, CLOUD_TOP);
  let inner = raySphere(origin, direction, CLOUD_BOTTOM);
  let end = min(outer.y, limit);
  var layer = Layer(vec3f(0.0), 1.0);
  var t = max(outer.x, 0.0);
  if (length(origin) < CLOUD_BOTTOM) {
    t = max(inner.y, 0.0);
  }
  if (end <= t) {
    return layer;
  }
  let drift = driftOf(frame.clouds.xyz);
  let start = amongClouds(origin, drift);
  let along = amongClouds(direction, drift);
  let sunward = amongClouds(sun, drift);
  let cosine = dot(direction, sun);
  var colours: CloudColours;
  var hasColours = false;
  t += jitter * ${f(L.finestStep)};
  for (var i = 0; i < ${L.steps} && t < end; i++) {
    if (t > inner.x && t < inner.y) {
      t = inner.y;
    }
    let p = start + along * t;
    let place = shellPlace(p);
    let seen = textureSampleLevel(cloudShell, shellSampler, place, 0.0);
    let coarse = depthKept(seen.r);
    let least = ${f(L.finestStep)} + t * ${f(L.stepGrows)};
    if (coarse < ${f(-L.curlMetres / 2)}) {
      t += max(-coarse - ${f(L.curlMetres / 2)}, least);
      continue;
    }
    let fine = 1.0 - smoothstep(${f(L.curlsFadeFrom)}, ${f(L.curlsGoneBy)}, t);
    let curl = curls(p) + wisps(p, t);
    let depth = coarse + curl * fine;
    let thickness = thicknessAt(depth);
    if (thickness <= 0.0) {
      t += max(-depth * 0.6, least * 0.6);
      continue;
    }
    if (!hasColours) {
      colours = coloursFromSky(origin + direction * t, sun, eveningShare(origin, sun));
      hasColours = true;
    }
    let ahead = p + sunward * ${f(L.nearShade)};
    let nearDepth = depthKept(textureSampleLevel(cloudShell, shellSampler, shellPlace(ahead), 0.0).r) + curls(ahead) * fine;
    let near = exp(-thicknessAt(nearDepth) * ${f(L.nearShade * L.keptThickness)});
    let reached = seen.g * near;
    let crevice = 1.0 - ${f(L.creviceDarkens)} * fine * smoothstep(${f(L.creviceMetres)}, ${f(-L.creviceMetres)}, curl);
    let open = seen.b * crevice;
    let lit = smoothstep(0.35, 1.0, reached);
    let low = mix(colours.under, colours.across, smoothstep(0.0, ${f(L.underReaches)}, place.z));
    let shaded = mix(low, colours.beside, lit * ${f(L.besideShare)}) * (0.3 + 0.7 * open) + colours.above * open * open * 0.3;
    let deepened = mix(low / max(low.r, max(low.g, low.b)), vec3f(1.0), smoothstep(0.0, ${f(L.sunColourFrom)}, reached));
    let source = colours.sunlit * deepened * scatteredSun(cosine, reached) * crevice * ${f(L.sunGain)} + shaded * ${f(L.skyGain)};
    let hazy = mix(behind, source, exp(-t / ${f(L.airMetres)}));
    let passes = exp(-thickness * least);
    layer.light += hazy * layer.transmittance * (1.0 - passes);
    layer.transmittance *= passes;
    if (layer.transmittance < 0.015) {
      layer.transmittance = 0.0;
      break;
    }
    t += least;
  }
  return layer;
}
`;
}

export interface CloudShellPlaces {
  readonly group: number;
  readonly shell: number;
  readonly sampler: number;
}

const octaves = Array.from({ length: L.octaves }, (_, octave) => ({ aim: L.octaveAim ** octave, strength: L.octaveLight ** octave, power: L.octaveReach ** octave / L.keptThickness }));

const SWELL = L.far.billows.reduce<number>((sum, { metres }) => sum + metres / 2, L.far.swells);

const farPhaseWgsl = octaves
  .map(({ aim, strength }) => `${f(strength)} * mix(phaseOf(cosine, ${f(L.forward * aim)}), phaseOf(cosine, ${f(L.back * aim)}), ${f(L.backShare)})`)
  .join(',\n    ');

export function cloudscapeFarWgsl(clouds: Cloudscape, { recipe: { shape } }: PlanetPlan, { group, shell, sampler }: CloudShellPlaces): string {
  return standaloneWgsl('farCloud', ['cloudsFar'], `
@group(${group}) @binding(${shell}) var cloudShell: texture_3d<f32>;
@group(${group}) @binding(${sampler}) var shellSampler: sampler;
${shellWgsl(clouds, shape.radius)}
${DRIFT_WGSL}
fn ballMet(origin: vec3f, direction: vec3f, radius: f32) -> vec2f {
  let nearest = dot(origin, direction);
  let within = nearest * nearest - dot(origin, origin) + radius * radius;
  if (within < 0.0) {
    return vec2f(-1.0);
  }
  return vec2f(-nearest - sqrt(within), -nearest + sqrt(within));
}

fn phaseOf(cosine: f32, g: f32) -> f32 {
  return (1.0 - g * g) / (${f(4 * Math.PI)} * pow(max(1.0 + g * g - 2.0 * g * cosine, 1e-4), 1.5));
}

fn spanOf(origin: vec3f, direction: vec3f) -> vec2f {
  let outer = ballMet(origin, direction, CLOUD_TOP);
  let inner = ballMet(origin, direction, CLOUD_BOTTOM);
  let ground = ballMet(origin, direction, ${f(shape.radius)});
  if (length(origin) < CLOUD_BOTTOM) {
    return select(vec2f(inner.y, outer.y), vec2f(0.0), ground.x > 0.0);
  }
  return vec2f(max(outer.x, 0.0), select(outer.y, inner.x, inner.x > 0.0));
}

fn phasesToward(cosine: f32) -> vec3f {
  return vec3f(
    ${farPhaseWgsl});
}

fn billowAt(p: vec3f, tile: f32) -> f32 {
  let q = p * (${f(2 * Math.PI)} / tile);
  return 0.5 - abs(dot(sin(q), cos(q.zxy * 1.31 + 0.7))) * 0.8;
}

fn billowsAt(p: vec3f) -> f32 {
  return ${L.far.billows.map(({ tile, metres }) => `billowAt(p, ${f(tile)}) * ${f(metres)}`).join(' + ')} + ${f(L.far.swells)};
}

fn cloudsFar(origin: vec3f, direction: vec3f, sun: vec3f, behind: vec3f, sunlight: vec3f, skylight: vec3f) -> vec4f {
  let span = spanOf(origin, direction);
  if (span.y <= span.x) {
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let drift = driftOf(frame.clouds.xyz);
  let start = amongClouds(origin, drift);
  let along = amongClouds(direction, drift);
  let sunward = amongClouds(sun, drift);
  let phases = phasesToward(dot(direction, sun));
  var light = vec3f(0.0);
  var passes = 1.0;
  var t = span.x;
  for (var i = 0; i < ${L.far.steps} && t < span.y && passes > 0.02; i++) {
    let p = start + along * t;
    let place = shellPlace(p);
    let seen = textureSampleLevel(cloudShell, shellSampler, place, 0.0);
    let coarse = depthKept(seen.r);
    if (coarse < ${f(-SWELL)}) {
      t += clamp((-coarse - ${f(SWELL)}) * 1.6, ${f(L.far.finest)}, ${f(L.far.leap)});
      continue;
    }
    let billow = billowsAt(p);
    let depth = coarse + billow;
    if (depth <= 0.0) {
      t += max(-depth, ${f(L.far.finest)});
      continue;
    }
    let covered = 1.0 - exp(-${f(L.far.finest * clouds.thickness)} * smoothstep(0.0, ${f(L.far.edge)}, depth));
    let ahead = p + sunward * ${f(L.far.shades)};
    let toSun = max(depthKept(textureSampleLevel(cloudShell, shellSampler, shellPlace(ahead), 0.0).r) + billowsAt(ahead), 0.0);
    let crevice = 1.0 - ${f(L.far.creviceDarkens)} * smoothstep(${f(SWELL * 0.8)}, ${f(2 * L.far.swells - SWELL)}, billow);
    let reached = seen.g * exp(-toSun * ${f(clouds.thickness * L.keptThickness)});
    let scattered = dot(phases, pow(max(vec3f(reached), vec3f(0.0)), vec3f(${octaves.map(({ power }) => f(power)).join(', ')})));
    let open = (0.3 + 0.7 * seen.b) * mix(${f(1 - L.far.underDims)}, 1.0, smoothstep(0.0, 0.5, place.z));
    let source = (sunlight * scattered * ${f(L.sunGain)} + skylight * open * ${f(L.skyGain)}) * crevice;
    light += mix(behind, source, exp(-t * ${f(1 / L.far.airMetres)})) * passes * covered;
    passes *= 1.0 - covered;
    t += ${f(L.far.finest)};
  }
  return vec4f(light, passes);
}
`);
}
