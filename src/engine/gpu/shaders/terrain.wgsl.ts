import { meanQuadWidth } from '../../world/cube-sphere.ts';
import { FOOTPRINT, PLANET, TERRAIN } from '../../world/terrain-params.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const FOOTPRINT_SLOTS = FOOTPRINT.capacity * 2;

export function terrainWgsl(seed: number): string {
  return `
${commonWgsl(seed, FOOTPRINT_SLOTS)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}

const SAND = vec3f(0.8, 0.6, 0.42);
const SAND_SHADOW = vec3f(0.42, 0.34, 0.42);
const ROCK = vec3f(0.56, 0.37, 0.27);
const ROCK_DARK = vec3f(0.36, 0.23, 0.18);
const MEADOW = vec3f(0.25, 0.42, 0.12);
const MEADOW_SUN = vec3f(0.52, 0.56, 0.2);
const SNOW = vec3f(0.9, 0.93, 1.0);
const WET_SAND = vec3f(0.55, 0.43, 0.32);
const SNOW_LATITUDE = ${TERRAIN.snowLatitude};
const SNOW_LAPSE = ${TERRAIN.snowLapse};
const SEA_LEVEL = ${TERRAIN.seaLevel};
const GRAIN_SCALE = 90.0;
const QUAD_WIDTH = ${meanQuadWidth().toFixed(4)};
const SKIRT_DEPTH = ${PLANET.skirtDepth.toFixed(2)};

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
}

fn gridPoint(chunk: u32, i: i32, j: i32) -> vec3f {
  return gridDirection(chunk, f32(i), f32(j)) * (PLANET_RADIUS + storedHeight(chunk, i, j));
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32, @builtin(instance_index) chunk: u32) -> VertexOut {
  let gridVertices = GRID_SIDE * GRID_SIDE;
  let skirt = vertex >= gridVertices;
  let id = select(vertex, vertex - gridVertices, skirt);
  let i = i32(id % GRID_SIDE);
  let j = i32(id / GRID_SIDE);
  let across = gridPoint(chunk, i + 1, j) - gridPoint(chunk, i - 1, j);
  let along = gridPoint(chunk, i, j + 1) - gridPoint(chunk, i, j - 1);
  let normal = normalize(cross(along, across));
  let direction = gridDirection(chunk, f32(i), f32(j));
  let radius = PLANET_RADIUS + storedHeight(chunk, i, j) - select(0.0, SKIRT_DEPTH, skirt);
  let world = direction * radius;
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal);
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
  let farField = smoothstep(QUAD_WIDTH / 4.0, QUAD_WIDTH / 1.5, length(fwidth(p)));
  let toCamera = frame.camera.xyz - p;
  let viewDistance = length(toCamera);
  let view = toCamera / viewDistance;
  let sun = frame.sun.xyz;
  let geometric = normalize(in.normal);
  let tf = tangentFrame(up);
  let steepness = 1.0 - dot(geometric, up);
  let rock = smoothstep(0.16, 0.34, steepness + 0.12 * gradientNoise3(p * 0.2, SEED + 12u));
  let height = length(p) - PLANET_RADIUS;
  let surfacePoint = up * PLANET_RADIUS;
  let shore = 1.0 - smoothstep(SEA_LEVEL + 0.15, SEA_LEVEL + 0.9, height);
  let dry = max(dryness(surfacePoint, SEED), shore);
  let snowLine = abs(up.y) + SNOW_LAPSE * (height - 8.0) + 0.04 * gradientNoise3(p * 0.15, SEED + 14u);
  let snow = smoothstep(SNOW_LATITUDE, SNOW_LATITUDE + 0.06, snowLine) * (1.0 - smoothstep(0.3, 0.5, steepness));
  let meadow = (1.0 - rock) * (1.0 - smoothstep(0.35, 0.65, dry)) * (1.0 - snow);
  let sand = (1.0 - rock) * (1.0 - meadow) * (1.0 - snow);

  let filterFade = (1.0 - smoothstep(4.0, 70.0, viewDistance)) * (1.0 - farField);
  var downhill = tf.wind;
  let tangentSlope = geometric - up * dot(geometric, up);
  if (length(tangentSlope) > 1e-3) {
    downhill = normalize(tangentSlope);
  }
  let steep = smoothstep(0.05, 0.2, steepness);
  let steepDir = normalize(mix(tf.side, downhill, 0.35));
  let bend = 3.5 * gradientNoise3(p * 0.12, SEED + 9u) + 1.2 * gradientNoise3(p * 0.45, SEED + 10u);
  let shallow = ripple(dot(p, tf.wind) * 26.0 + bend) * tf.wind;
  let steepRipple = ripple(dot(p, steepDir) * 18.0 + bend * 0.6) * steepDir;
  let rippleSlope = mix(shallow, steepRipple, steep) * 0.07 * filterFade * sand;
  let strata = ripple(length(p) * 9.0 + 2.0 * gradientNoise3(p * 0.3, SEED + 11u));
  var n = normalize(geometric - rippleSlope - up * strata * 0.06 * filterFade * rock);
  let prints = footprintField(p, up);
  n = normalize(n - prints.slope * sand);
  let hollow = clamp(1.0 + prints.depth * 8.0 * sand, 0.6, 1.0);
  let smoothNormal = n;

  let grainStrength = 0.08 * (1.0 - smoothstep(1.0, 9.0, viewDistance));
  let grainNormal = randomUnit(vec3i(floor(p * GRAIN_SCALE)), 21u);
  n = normalize(n + (grainNormal - n * dot(grainNormal, n)) * grainStrength);

  var shadow = 1.0;
  if (dot(geometric, sun) > -0.1) {
    shadow = terrainShadow(p + geometric * 0.05, sun);
  } else {
    shadow = 0.0;
  }
  let sunLight = sunLightAt(p, sun, frame.sun.w);
  let flattened = n - up * dot(n, up) * 0.4 * sand;
  let sharpness = mix(mix(4.0, 1.6, farField), 1.3, rock + meadow * 0.6 + snow * 0.4);
  let contrast = clamp(sharpness * (dot(flattened, sun) + 0.25 * meadow), 0.0, 1.0) * shadow;
  let tone = 0.5 + 0.5 * gradientNoise3(p * 0.07, SEED + 13u);
  let rockColor = mix(ROCK_DARK, ROCK, clamp(tone + 0.3 * strata, 0.0, 1.0));
  let patches = smoothstep(-0.3, 0.5, gradientNoise3(p * 0.09, SEED + 15u) + 0.4 * gradientNoise3(p * 0.6, SEED + 16u));
  let grassColor = mix(MEADOW, MEADOW_SUN, patches * 0.7 + 0.3 * smoothstep(0.2, 0.6, dry));
  let sandColor = mix(SAND * (0.92 + 0.16 * tone), WET_SAND, smoothstep(SEA_LEVEL + 0.4, SEA_LEVEL - 0.1, height));
  let albedo = sandColor * sand + rockColor * rock + grassColor * meadow + SNOW * snow;
  let ambient = (SAND_SHADOW * sand + rockColor * 0.7 * rock + grassColor * 0.55 * meadow + SNOW * 0.75 * snow) * skyAmbient(n, sun) * hollow;
  let lit = albedo * sunLight;
  var color = mix(ambient, lit + ambient, contrast);

  let fresnel = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 4.0);
  color += fresnel * 0.18 * (sunLight * 0.25 + skyAmbient(up, sun)) * sand;

  let halfway = normalize(sun + view);
  color += pow(clamp(dot(smoothNormal, halfway), 0.0, 1.0), 90.0) * 0.5 * sunLight * shadow * sand;

  let glitterNormal = randomUnit(vec3i(floor(p * GRAIN_SCALE * 0.7)), 33u);
  let sparkle = smoothstep(0.9975, 1.0, dot(glitterNormal, halfway)) * (1.0 - smoothstep(2.0, 12.0, viewDistance));
  color += sparkle * 2.0 * sunLight * shadow * sand;

  return vec4f(color, 1.0);
}
`;
}
