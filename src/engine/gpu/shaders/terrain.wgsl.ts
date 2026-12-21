import { meanQuadWidth } from '../../world/cube-sphere.ts';
import { FOOTPRINT, PLANET, TRAIL } from '../../world/terrain-params.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { BIOME_WGSL, BROAD_NORMAL_WGSL } from './biome.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const FOOTPRINT_SLOTS = FOOTPRINT.capacity * 2 + FOOTPRINT.capacity / FOOTPRINT.groupSize;

export function terrainWgsl(seed: number): string {
  return `
${commonWgsl(seed, FOOTPRINT_SLOTS)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${BIOME_WGSL}
${BROAD_NORMAL_WGSL}

const SAND = vec3f(0.8, 0.6, 0.42);
const SAND_SHADOW = vec3f(0.42, 0.34, 0.42);
const ROCK = vec3f(0.56, 0.37, 0.27);
const ROCK_DARK = vec3f(0.36, 0.23, 0.18);
const SNOW = vec3f(0.9, 0.93, 1.0);
const SCREE = vec3f(0.6, 0.58, 0.55);
const WET_SAND = vec3f(0.55, 0.43, 0.32);
const GRAIN_SCALE = 90.0;
const QUAD_WIDTH = ${meanQuadWidth().toFixed(4)};
const SKIRT_DEPTH = ${PLANET.skirtDepth.toFixed(2)};

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) weights: vec4f,
  @location(3) climate: vec4f,
}

const FOOTPRINT_CAPACITY: u32 = ${FOOTPRINT.capacity}u;
const FOOTPRINT_GROUP: u32 = ${FOOTPRINT.groupSize}u;
const TRAIL_LONGEST_GAP = ${TRAIL.longestGap.toFixed(2)};
const FOOTPRINT_REACH_SQUARED = ${(FOOTPRINT.reach ** 2).toFixed(4)};
const DETAIL_REACH = 70.0;
const SHADOW_REACH = 500.0;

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
  let slot = (chunk * HEIGHTS_PER_CHUNK + u32(j + 1) * HEIGHT_SIDE + u32(i + 1)) * 2u;
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal, unpack4x8unorm(surface[slot]), unpack4x8unorm(surface[slot + 1u]));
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

fn trailBetween(p: vec3f, up: vec3f, before: vec3f, print: vec4f, after: vec3f) -> PrintField {
  if (max(distance(before, print.xyz), distance(print.xyz, after)) > TRAIL_LONGEST_GAP) {
    return PrintField(0.0, vec3f(0.0));
  }
  let start = 0.5 * (before + print.xyz);
  let span = 0.5 * (print.xyz + after) - start;
  let along = dot(p - start, span) / max(dot(span, span), 1e-6);
  if (along < 0.0 || along >= 1.0) {
    return PrintField(0.0, vec3f(0.0));
  }
  let off = p - (start + span * along);
  let flat = off - up * dot(off, up);
  let across = length(flat);
  let furrow = trailDeformation(across, print.w);
  return PrintField(furrow.x, flat / max(across, 1e-4) * furrow.y);
}

fn footprintField(p: vec3f, up: vec3f) -> PrintField {
  var total = PrintField(0.0, vec3f(0.0));
  let count = min(u32(frame.walker.w), FOOTPRINT_CAPACITY);
  for (var first = 0u; first < count; first += FOOTPRINT_GROUP) {
    let bound = footprints[FOOTPRINT_CAPACITY * 2u + first / FOOTPRINT_GROUP];
    let away = p - bound.xyz;
    if (dot(away, away) > bound.w * bound.w) {
      continue;
    }
    for (var i = first; i < min(first + FOOTPRINT_GROUP, count); i++) {
      let print = footprints[i * 2u];
      let d = p - print.xyz;
      if (dot(d, d) < FOOTPRINT_REACH_SQUARED && print.w > 0.01) {
        let forward = footprints[i * 2u + 1u].xyz;
        let right = normalize(cross(forward, up));
        let one = footprintDeformation(dot(d, forward), dot(d, right), print.w);
        total.depth += one.offset;
        total.slope += forward * one.slope.x + right * one.slope.y;
        if (i > 0u && i + 1u < count) {
          let furrow = trailBetween(p, up, footprints[(i - 1u) * 2u].xyz, print, footprints[(i + 1u) * 2u].xyz);
          total.depth += furrow.depth;
          total.slope += furrow.slope;
        }
      }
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
  let height = length(p) - PLANET_RADIUS;
  let biome = Biome(in.weights.x, in.weights.y, in.weights.z, in.weights.w, in.climate.x, in.climate.y, in.climate.z);
  let rock = biome.rock;
  let snow = biome.snow;
  let meadow = biome.meadow;
  let sand = biome.sand;
  let detailed = viewDistance < DETAIL_REACH;

  let filterFade = (1.0 - smoothstep(4.0, 70.0, viewDistance)) * (1.0 - farField);
  var downhill = tf.wind;
  let tangentSlope = geometric - up * dot(geometric, up);
  if (length(tangentSlope) > 1e-3) {
    downhill = normalize(tangentSlope);
  }
  let steep = smoothstep(0.05, 0.2, steepness);
  let steepDir = normalize(mix(tf.side, downhill, 0.35));
  var rippleSlope = vec3f(0.0);
  if (detailed && sand > 0.01) {
    let bend = 3.5 * gradientNoise3(p * 0.12, SEED + 9u) + 1.2 * gradientNoise3(p * 0.45, SEED + 10u);
    let shallow = ripple(dot(p, tf.wind) * 26.0 + bend) * tf.wind;
    let steepRipple = ripple(dot(p, steepDir) * 18.0 + bend * 0.6) * steepDir;
    rippleSlope = mix(shallow, steepRipple, steep) * 0.07 * filterFade * sand;
  }
  var strata = 0.0;
  if (rock > 0.01) {
    strata = ripple(length(p) * 9.0 + 2.0 * gradientNoise3(p * 0.3, SEED + 11u));
  }
  var n = normalize(geometric - rippleSlope - up * strata * 0.06 * filterFade * rock);
  let prints = footprintField(p, up);
  n = normalize(n - prints.slope * sand);
  let hollow = clamp(1.0 + prints.depth * 8.0 * sand, 0.6, 1.0);
  let smoothNormal = n;

  let grainStrength = 0.08 * (1.0 - smoothstep(1.0, 9.0, viewDistance));
  let grainNormal = randomUnit(vec3i(floor(p * GRAIN_SCALE)), 21u);
  n = normalize(n + (grainNormal - n * dot(grainNormal, n)) * grainStrength);

  var shadow = 1.0;
  let facing = smoothstep(-0.15, 0.25, dot(geometric, sun));
  if (dot(geometric, sun) <= -0.1) {
    shadow = 0.0;
  } else if (viewDistance < SHADOW_REACH) {
    shadow = terrainShadow(p + geometric * 0.05, sun, shadowSteps(viewDistance));
  } else {
    shadow = facing;
  }
  shadow = mix(shadow, facing, smoothstep(80.0, SHADOW_REACH, viewDistance));
  let sunLight = sunLightAt(p, sun, frame.sun.w);
  let flattened = n - up * dot(n, up) * 0.4 * sand;
  let sharpness = mix(mix(4.0, 1.6, farField), 1.3, rock + meadow * 0.6 + snow * 0.4);
  let contrast = clamp(sharpness * (dot(flattened, sun) + 0.25 * meadow), 0.0, 1.0) * shadow;
  let tone = in.climate.w;
  let rockColor = mix(mix(ROCK_DARK, ROCK, clamp(tone + 0.3 * strata, 0.0, 1.0)), SCREE * (0.85 + 0.3 * tone), biome.scree * 0.8);
  var grassColor = MEADOW;
  if (meadow > 0.01) {
    grassColor = meadowColor(p, biome);
  }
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
