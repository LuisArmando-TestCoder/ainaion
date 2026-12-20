import { FOOTPRINT, PLANET } from '../../world/terrain-params.ts';
import { meanCellWidth } from '../../world/hex-planet.ts';
import { commonWgsl, VOXEL_WGSL, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';

export const FOOTPRINT_SLOTS = FOOTPRINT.capacity * 2;

export function terrainWgsl(seed: number): string {
  return `
${commonWgsl(seed, FOOTPRINT_SLOTS)}
${WORLD_BINDINGS_WGSL}
${VOXEL_WGSL}

const SAND = vec3f(0.8, 0.6, 0.42);
const SAND_SHADOW = vec3f(0.42, 0.34, 0.42);
const GRAIN_SCALE = 90.0;
const CELL_WIDTH = ${meanCellWidth(PLANET.frequency, PLANET.radius).toFixed(4)};

struct VertexIn {
  @location(0) position: vec3f,
  @location(1) normal: vec4f,
  @location(2) material: vec4f,
}

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) ao: f32,
  @location(3) tint: f32,
}

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
  return VertexOut(frame.viewProjection * vec4f(in.position, 1.0), in.position, in.normal.xyz, in.material.x, in.material.y);
}

fn randomUnit(cell: vec3i, salt: u32) -> vec3f {
  let h = hash3(cell, SEED + salt);
  let a = f32(h & 0x3ffu) / 1023.0 * 2.0 * PI;
  let z = f32((h >> 10u) & 0x3ffu) / 1023.0 * 2.0 - 1.0;
  let s = sqrt(1.0 - z * z);
  return vec3f(s * cos(a), s * sin(a), z);
}

struct Frame3 {
  up: vec3f,
  wind: vec3f,
  side: vec3f,
}

fn tangentFrame(up: vec3f) -> Frame3 {
  var wind = WIND - up * dot(WIND, up);
  if (dot(wind, wind) < 1e-4) {
    wind = cross(up, vec3f(0.0, 0.0, 1.0));
  }
  wind = normalize(wind);
  return Frame3(up, wind, cross(up, wind));
}

fn macroSlope(up: vec3f, f: Frame3) -> vec2f {
  let eps = 0.8;
  let h0 = surfaceHeight(up * PLANET_RADIUS, SEED);
  let h1 = surfaceHeight(normalize(up * PLANET_RADIUS + f.wind * eps) * PLANET_RADIUS, SEED);
  let h2 = surfaceHeight(normalize(up * PLANET_RADIUS + f.side * eps) * PLANET_RADIUS, SEED);
  return vec2f(h1 - h0, h2 - h0) / eps;
}

fn ripple(phase: f32) -> f32 {
  return cos(phase) + 0.4 * cos(2.0 * phase + 0.7);
}

struct PrintField {
  depth: f32,
  slope: vec3f,
}

fn footprintField(p: vec3f, up: vec3f) -> PrintField {
  var total = PrintField(0.0, vec3f(0.0));
  let count = min(u32(frame.walker.w), FOOTPRINT_SLOTS / 2u);
  for (var i = 0u; i < count; i++) {
    let print = footprints[i * 2u];
    let d = p - print.xyz;
    if (dot(d, d) < 0.36 && print.w > 0.01) {
      let forward = footprints[i * 2u + 1u].xyz;
      let right = normalize(cross(forward, up));
      let one = footprintDeformation(dot(d, forward), dot(d, right), print.w);
      total.depth += one.offset;
      total.slope += forward * one.slope.x + right * one.slope.y;
    }
  }
  return total;
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let p = in.world;
  let up = normalize(p);
  let farField = smoothstep(CELL_WIDTH / 4.0, CELL_WIDTH / 1.5, length(fwidth(p)));
  let toCamera = frame.camera.xyz - p;
  let viewDistance = length(toCamera);
  let view = toCamera / viewDistance;
  let sun = frame.sun.xyz;
  let geometric = normalize(in.normal);
  let isCap = dot(geometric, up) > 0.9;
  let tf = tangentFrame(up);

  var slope = vec2f(0.0);
  if (isCap && viewDistance < 160.0) {
    slope = macroSlope(up, tf);
  }
  let macroNormal = normalize(up - tf.wind * slope.x - tf.side * slope.y);
  var hollow = 1.0;
  var n = select(geometric, normalize(mix(geometric, macroNormal, 0.5)), isCap);

  let filterFade = 1.0 - smoothstep(4.0, 70.0, viewDistance);
  let steep = smoothstep(0.2, 0.6, length(slope));
  if (isCap) {
    var downhill = tf.wind;
    if (length(slope) > 1e-3) {
      downhill = normalize(tf.wind * slope.x + tf.side * slope.y);
    }
    let shallowDir = tf.wind;
    let steepDir = normalize(mix(tf.side, downhill, 0.35));
    let bend = 3.5 * gradientNoise3(p * 0.12, SEED + 9u) + 1.2 * gradientNoise3(p * 0.45, SEED + 10u);
    let shallow = ripple(dot(p, shallowDir) * 26.0 + bend) * shallowDir;
    let steepRipple = ripple(dot(p, steepDir) * 18.0 + bend * 0.6) * steepDir;
    let rippleSlope = mix(shallow, steepRipple, steep) * 0.07 * filterFade;
    n = normalize(n - rippleSlope);
    let prints = footprintField(p, up);
    n = normalize(n - prints.slope);
    hollow = clamp(1.0 + prints.depth * 8.0, 0.6, 1.0);
  } else {
    let strata = ripple(length(p) * 13.0 + 2.0 * gradientNoise3(p * 0.3, SEED + 11u));
    n = normalize(n - up * strata * 0.05 * filterFade);
  }
  let smoothNormal = n;

  let grainStrength = 0.08 * (1.0 - smoothstep(1.0, 9.0, viewDistance));
  let grainCell = vec3i(floor(p * GRAIN_SCALE));
  let grainNormal = randomUnit(grainCell, 21u);
  n = normalize(n + (grainNormal - n * dot(grainNormal, n)) * grainStrength);

  n = normalize(mix(n, up, farField));
  var shadow = 1.0;
  if (farField < 1.0) {
    shadow = select(0.0, voxelShadow(p + geometric * 0.03, sun), dot(geometric, sun) > -0.05);
  }
  shadow = mix(shadow, 1.0, farField);
  let sunLight = sunLightAt(p, sun, frame.sun.w);
  let flattened = n - up * dot(n, up) * 0.4;
  let contrast = clamp(mix(4.0, 1.6, farField) * dot(flattened, sun), 0.0, 1.0) * shadow;
  let ao = mix(in.ao * hollow, 0.85, farField);
  let albedo = SAND * (0.9 + 0.2 * in.tint);
  let ambient = SAND_SHADOW * skyAmbient(up, sun) * ao;
  let lit = albedo * sunLight * (0.55 + 0.45 * ao);
  var color = mix(ambient, lit + ambient, contrast);

  let fresnel = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 4.0);
  color += fresnel * 0.18 * (sunLight * 0.25 + skyAmbient(up, sun)) * ao;

  let halfway = normalize(sun + view);
  color += pow(clamp(dot(smoothNormal, halfway), 0.0, 1.0), 90.0) * 0.5 * sunLight * shadow;

  let glitterNormal = randomUnit(vec3i(floor(p * GRAIN_SCALE * 0.7)), 33u);
  let sparkle = smoothstep(0.9975, 1.0, dot(glitterNormal, halfway)) * (1.0 - smoothstep(2.0, 12.0, viewDistance));
  color += sparkle * 2.0 * sunLight * shadow;

  return vec4f(color, 1.0);
}
`;
}
