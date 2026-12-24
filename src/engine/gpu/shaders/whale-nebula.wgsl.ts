/** @central The nebula a space whale swims in and dissolves into. Each whale has a box in its own space, one whale long to a unit; a ray marches through the box, gathering gas that glows in the whale's hues, is lit by the stars embedded in it, and scatters sunlight, Saturn's light and the black hole's fire, shadowing itself. The clouds are read where their gas began before the fluid of whale-fluid.wgsl.ts carried it, so they bend and curl around the swimming body, and stirred gas glows. While the sun stands low the gas shines by itself: it lets the bright sky through, its light splits into neon bands by the way it travelled, and sparks burn in it with rays and rings that split into colours. The skin is laid in where the ray meets it. The output is light with cover in alpha. */
import { NEBULA, NEBULA_SPARKS, NEBULA_STARS, TWILIGHT_SHINE } from '../../world/space-whale.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { whaleLightWgsl } from './whale-light.wgsl.ts';

const N = NEBULA;
const T = TWILIGHT_SHINE;
const channels = (scaleOf: (step: number) => number): string => vec3([1, 0, -1].map(scaleOf));

export function whaleNebulaWgsl(seed: number): string {
  return `
${whaleLightWgsl(seed)}
@group(2) @binding(0) var sceneDepth: texture_depth_2d;
@group(2) @binding(1) var skinLight: texture_2d<f32>;
@group(2) @binding(2) var skinDepth: texture_depth_2d;
@group(3) @binding(0) var gasBefore: texture_3d<f32>;
@group(3) @binding(1) var gasNow: texture_3d<f32>;
@group(3) @binding(2) var tankSampler: sampler;
@group(3) @binding(3) var<uniform> tankBlend: vec4f;
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
const LEAST = ${vec3(N.least)};
const MOST = ${vec3(N.most)};
const STEPS = ${N.steps};
const DUST = vec3f(0.5, 0.2, 0.09);
const GOLD = vec3f(1.0, 0.72, 0.28);
const PALE_BLUE = vec3f(0.55, 0.85, 1.0);
const EMBEDDED = array<vec4f, ${NEBULA_STARS.length}>(${NEBULA_STARS.map(({ at, bright }) => `vec4f(${[...at, bright].map(f).join(', ')})`).join(', ')});
const EMBEDDED_WARMTH = array<f32, ${NEBULA_STARS.length}>(${NEBULA_STARS.map(({ warm }) => f(warm)).join(', ')});

const SPARKS = array<vec4f, ${NEBULA_SPARKS.length}>(${NEBULA_SPARKS.map(({ at, size }) => `vec4f(${[...at, size].map(f).join(', ')})`).join(', ')});
const SPARK_HUES = array<f32, ${NEBULA_SPARKS.length}>(${NEBULA_SPARKS.map(({ hue }) => f(hue)).join(', ')});
const SPLIT = ${channels((step) => 1 + step * T.dispersion)};

struct GasOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) which: u32,
}

@vertex
fn gasVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) which: u32) -> GasOut {
  let corners = array<u32, 36>(0u, 2u, 1u, 1u, 2u, 3u, 4u, 5u, 6u, 5u, 7u, 6u, 0u, 1u, 4u, 1u, 5u, 4u, 2u, 6u, 3u, 3u, 6u, 7u, 0u, 4u, 2u, 2u, 4u, 6u, 1u, 3u, 5u, 3u, 7u, 5u);
  let corner = corners[vertex];
  let share = vec3f(f32(corner & 1u), f32((corner >> 1u) & 1u), f32(corner >> 2u));
  let at = mix(LEAST, MOST, share);
  let whale = whales[which];
  let side = cross(whale.back.xyz, whale.heading.xyz);
  let world = whale.place.xyz + (side * at.x + whale.back.xyz * at.y + whale.heading.xyz * at.z) * whale.place.w;
  return GasOut(frame.viewProjection * vec4f(world, 1.0), which);
}

fn within(p: vec3f, centre: vec3f, reach: vec3f) -> f32 {
  return 1.0 - length((p - centre) / reach);
}

struct Gas {
  density: f32,
  heat: f32,
  dust: f32,
}

fn envelope(p: vec3f) -> f32 {
  let plume = within(p, vec3f(0.0, 0.15, -0.14), vec3f(0.21, 0.25, 0.54));
  let trail = within(p, vec3f(0.0, 0.03, -0.68), vec3f(0.2, 0.15, 0.56));
  let veil = within(p, vec3f(0.0, 0.06, -0.1), vec3f(0.36, 0.3, 0.76)) * 0.34;
  return max(max(plume, trail * 0.85), veil);
}

fn stirredAt(at: vec3f) -> vec4f {
  let share = (at - LEAST) / (MOST - LEAST);
  return mix(textureSampleLevel(gasBefore, tankSampler, share, 0.0), textureSampleLevel(gasNow, tankSampler, share, 0.0), tankBlend.x);
}

fn gasAt(at: vec3f, which: u32, drifted: vec3f, phase: f32) -> Gas {
  let p = vec3f(at.xy - spineOffset(which, at.z), at.z) + drifted;
  let shape = envelope(p - 0.45 * drifted);
  if (shape <= 0.0) {
    return Gas(0.0, 0.0, 0.0);
  }
  let flow = vec3f(phase * 1.7, phase, frame.camera.w * ${f(N.drift)});
  let broad = textureSampleLevel(billows, gasSampler, p * vec3f(0.95, 0.95, 0.62) + flow * 0.5, 0.0);
  let bent = p + (broad.rgb - vec3f(0.5)) * vec3f(0.2, 0.2, 0.3);
  let fine = textureSampleLevel(wisps, gasSampler, bent * vec3f(1.5, 1.5, 0.8) + flow, 0.0);
  let threads = pow(max(1.0 - abs(2.0 * fine.r - 1.0), 0.0), 3.0) * 0.6 + pow(max(1.0 - abs(2.0 * fine.g - 1.0), 0.0), 4.0) * 0.4;
  let edge = smoothstep(0.0, 0.3, shape);
  let body = smoothstep(0.12, 0.85, shape + (broad.r * 0.5 + broad.g * 0.3 + fine.g * 0.2 - 0.52) * 1.7) * edge;
  let clumps = smoothstep(0.35, 0.8, fine.r * 0.5 + fine.g * 0.3 + fine.b * 0.2);
  let density = body * (0.08 + 1.3 * threads * clumps + 0.5 * clumps * clumps) + 0.03 * edge;
  let flank = smoothstep(0.05, -0.05, p.y) * smoothstep(-0.3, -0.02, p.z);
  return Gas(density * (1.0 - 0.75 * flank), threads * clumps, smoothstep(0.42, 0.7, broad.g) * body);
}

fn shadowed(at: vec3f, toLight: vec3f, which: u32, drifted: vec3f, phase: f32) -> f32 {
  var depth = 0.0;
  for (var i = 0; i < ${N.lightSteps}; i++) {
    let reach = 0.05 * f32(i * i + 1);
    depth += gasAt(at + toLight * reach, which, drifted, phase).density * (0.05 + 0.05 * f32(i));
  }
  return exp(-depth * ${f(N.density)} * 0.35);
}

fn starFlare(origin: vec3f, direction: vec3f, limit: f32, pixel: f32) -> vec3f {
  var light = vec3f(0.0);
  for (var i = 0; i < ${NEBULA_STARS.length}; i++) {
    let star = EMBEDDED[i];
    let along = dot(star.xyz - origin, direction);
    if (along <= 0.0 || along > limit) {
      continue;
    }
    let away = length(star.xyz - origin - direction * along);
    let core = 0.0035 * star.w;
    light += mix(PALE_BLUE, GOLD, EMBEDDED_WARMTH[i]) * star.w * (9.0 * smoothstep(core + pixel, 0.0, away) + 0.5 * exp(-away * 75.0));
  }
  return light;
}

fn twilightAt(up: vec3f) -> f32 {
  let height = dot(up, frame.sun.xyz);
  return smoothstep(${T.wakes.map(f).join(', ')}, height) * (1.0 - smoothstep(${T.sleeps.map(f).join(', ')}, height));
}

fn neon(turn: f32) -> vec3f {
  let wave = 0.5 + 0.5 * cos(6.2831853 * (vec3f(turn) + vec3f(0.0, 0.67, 0.33)));
  return pow(max(wave, vec3f(0.0)), vec3f(${f(T.neon)})) * ${vec3(T.tint)};
}

fn sparkFlare(origin: vec3f, direction: vec3f, up: vec3f, limit: f32, pixel: f32) -> vec3f {
  let right = normalize(cross(direction, up));
  let above = cross(right, direction);
  var light = vec3f(0.0);
  for (var i = 0; i < ${NEBULA_SPARKS.length}; i++) {
    let spark = SPARKS[i];
    let toSpark = spark.xyz - origin;
    let along = dot(toSpark, direction);
    let aside = abs(vec2f(dot(toSpark, right), dot(toSpark, above)));
    let away = length(aside);
    let size = spark.w;
    if (along <= 0.0 || along > limit || away > ${f(T.spikeLength * 5)} * size) {
      continue;
    }
    let beat = 0.72 + 0.28 * sin(frame.camera.w * ${f(T.twinkles)} * (0.6 + SPARK_HUES[i]) + 40.0 * SPARK_HUES[i]);
    let core = ${f(T.sparkCore)} * size + pixel;
    let long = SPLIT * ${f(T.spikeLength)} * size * beat;
    let thin = ${f(T.spikeThin)} * size + pixel * 0.7;
    let spikes = exp(-vec3f(aside.x) / long) * exp(-aside.y / thin) + exp(-vec3f(aside.y) / long) * exp(-aside.x / thin);
    let offRing = (vec3f(away) - SPLIT * ${f(T.ringRadius)} * size) / (${f(T.ringThin)} * size + pixel);
    let hue = mix(vec3f(1.0), neon(SPARK_HUES[i]), 0.55);
    light += beat * size * (hue * smoothstep(core * 1.8, 0.0, away) + hue * spikes * 0.45 + exp(-offRing * offRing) * ${f(T.ringShare)});
  }
  return light * ${f(T.sparkLight)};
}

@fragment
fn gasFragment(in: GasOut) -> @location(0) vec4f {
  let whale = whales[in.which];
  let size = whale.place.w;
  let toLocal = transpose(mat3x3f(cross(whale.back.xyz, whale.heading.xyz), whale.back.xyz, whale.heading.xyz));
  let pixel = vec2i(in.clip.xy);
  let ndc = vec2f(in.clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - in.clip.y / frame.screen.y * 2.0);
  let eye = frame.camera.xyz;
  let ray = normalize(unproject(ndc, 0.0001) - eye);
  let origin = toLocal * (eye - whale.place.xyz) / size;
  let direction = toLocal * ray;
  let one = (LEAST - origin) / direction;
  let two = (MOST - origin) / direction;
  let near = min(one, two);
  let far = max(one, two);
  let start = max(max(near.x, max(near.y, near.z)), entryMetres(eye, ray) / size);
  var end = min(far.x, min(far.y, far.z));
  let ground = textureLoad(sceneDepth, pixel, 0);
  if (ground > 0.0) {
    end = min(end, length(unproject(ndc, ground) - eye) / size);
  }
  if (end <= start) {
    discard;
  }
  var skinAt = 1e9;
  let skinZ = textureLoad(skinDepth, pixel, 0);
  if (skinZ > 0.0) {
    skinAt = length(unproject(ndc, skinZ) - eye) / size;
  }
  var skin = textureLoad(skinLight, pixel, 0);
  if (skinAt < start && skin.a > 0.5) {
    discard;
  }
  if (skinAt < start || skinAt > end) {
    skin = vec4f(0.0);
  }

  let phase = whale.heading.w;
  let shines = twilightAt(normalize(eye));
  let hues = huesOf(whale.back.w);
  let light = spaceLightAt(whale.place.xyz);
  let toSun = toLocal * frame.sun.xyz;
  let sunPhase = mix(henyeyGreenstein(dot(ray, frame.sun.xyz), ${f(N.forward)}), 0.08, 0.35) * 6.0;
  let saturnPhase = henyeyGreenstein(dot(ray, SPACE_TO_SATURN), 0.4) * 6.0;
  let holePhase = henyeyGreenstein(dot(ray, SPACE_TO_HOLE), 0.5) * 6.0;
  let stepLength = (end - start) / f32(STEPS);
  let jitter = interleaved(in.clip.xy, frame.screen.z % 64.0);
  var gathered = vec3f(0.0);
  var passes = 1.0;
  var isPlaced = false;
  for (var i = 0; i < STEPS; i++) {
    let t = start + (f32(i) + jitter) * stepLength;
    if (!isPlaced && t > skinAt) {
      gathered += skin.rgb * passes;
      passes *= 1.0 - skin.a;
      isPlaced = true;
    }
    if (passes < 0.02) {
      break;
    }
    let p = origin + direction * t;
    let stirred = stirredAt(p);
    var gas = gasAt(p, in.which, stirred.xyz, phase);
    if (gas.density <= 0.001) {
      continue;
    }
    let began = p + stirred.xyz;
    let curl = textureSampleLevel(billows, gasSampler, began * vec3f(1.3, 1.5, 0.8) + vec3f(phase), 0.0);
    let drawnOut = began + (curl.gbr - vec3f(0.45)) * vec3f(0.13, 0.16, 0.2);
    let grain = textureSampleLevel(wisps, gasSampler, drawnOut * vec3f(2.3, 2.5, 1.15) + vec3f(gas.heat * 0.12, gas.dust * 0.1, frame.camera.w * ${f(N.drift * 1.5)}), 0.0);
    let vein = pow(max(1.0 - abs(2.0 * mix(grain.r, grain.b, 0.4) - 1.0), 0.0), 4.0);
    let hollow = smoothstep(0.3, 0.72, grain.r * 0.5 + grain.g * 0.35 + grain.b * 0.15);
    gas.density *= 0.12 + 2.0 * hollow * hollow + 1.1 * vein;
    gas.density *= 1.0 + ${f(N.stirredGas)} * stirred.w;
    gas.heat = clamp(${f(N.stirredGlow)} * stirred.w * hollow * smoothstep(0.02, 0.3, gas.density) + gas.heat * 0.6 + (0.35 * vein + 0.4 * hollow) * smoothstep(0.02, 0.35, gas.density), 0.0, 1.0);
    var embedded = vec3f(0.0);
    for (var s = 0; s < ${NEBULA_STARS.length}; s++) {
      let apart = p - EMBEDDED[s].xyz;
      embedded += mix(PALE_BLUE, GOLD, EMBEDDED_WARMTH[s]) * EMBEDDED[s].w * ${f(N.starGlow)} / (dot(apart, apart) + 0.0012);
    }
    let own = mix(hues.main, hues.bright, smoothstep(0.12, 0.6, gas.heat)) * (0.12 + 1.6 * gas.heat);
    let albedo = mix(mix(hues.main, vec3f(0.8), 0.35), DUST, gas.dust * 0.85);
    let scattered = albedo * (light.sun * sunPhase * shadowed(p, toSun, in.which, stirred.xyz, phase) * ${f(N.sunScatter)} + light.saturn * saturnPhase + light.hole * holePhase + STARLIGHT * 2.0 + embedded * 3.0);
    let lit = pow(max(gas.heat, 0.0), 1.5) * (0.35 + 1.1 * vein);
    let bent = neon(dot(drawnOut, vec3f(0.8, 1.3, 1.0)) * ${f(T.bands)} + ${f(T.bendsLight)} * (grain.g + curl.r) + 0.35 * dot(direction, vec3f(0.6, 0.5, 0.6)) + phase + frame.camera.w * ${f(N.drift)});
    let shining = (bent * (0.1 + 2.4 * lit) + vec3f(0.7 * lit * lit * lit)) * ${f(T.glow)};
    let calm = own * (1.0 - 0.75 * gas.dust) * ${f(N.glow)} * 0.2 + scattered * 0.35;
    let absorbed = 1.0 - exp(-gas.density * ${f(N.density)} * stepLength);
    gathered += mix(calm, shining, shines) * absorbed * passes;
    passes *= 1.0 - absorbed * (1.0 - ${f(T.clears)} * shines);
  }
  if (!isPlaced) {
    gathered += skin.rgb * passes;
    passes *= 1.0 - skin.a;
  }
  let across = start * 2.0 / (frame.screen.y * 1.4);
  gathered += starFlare(origin, direction, min(end, select(1e9, skinAt, skin.a > 0.5)), across);
  if (shines > 0.0) {
    gathered += shines * sparkFlare(origin, direction, toLocal * normalize(eye), min(end, select(1e9, skinAt, skin.a > 0.5)), across);
  }
  return vec4f(gathered, 1.0 - passes);
}
`;
}
