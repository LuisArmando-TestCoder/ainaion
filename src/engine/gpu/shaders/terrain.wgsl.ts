import { FOOTPRINT } from '../../world/terrain-params.ts';
import { commonWgsl } from './common.wgsl.ts';

export function terrainWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
const FOOTPRINT_CAPACITY: u32 = ${FOOTPRINT.capacity}u;

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read_write> bakedCells: array<vec2f>;
@group(0) @binding(2) var<storage, read> cells: array<vec2f>;
@group(0) @binding(3) var<uniform> footprints: array<vec4f, ${FOOTPRINT.capacity}>;

@compute @workgroup_size(64)
fn bake(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= GRID_SIZE * GRID_SIZE) {
    return;
  }
  let p = gridPoint(id.x, frame.grid);
  let h = height(p, SEED);
  bakedCells[id.x] = vec2f(h, sunVisibility(vec3f(p.x, h + 0.05, p.y), frame.sun.xyz, SEED));
}

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) light: f32,
}

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> VertexOut {
  let p = gridPoint(index, frame.grid);
  let cell = cells[index];
  let world = vec3f(p.x, cell.x, p.y);
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, cell.y);
}

fn footprintField(p: vec2f) -> Deformation {
  var total = Deformation(0.0, vec2f(0.0));
  let count = min(u32(frame.grid.w), FOOTPRINT_CAPACITY);
  for (var i = 0u; i < count; i++) {
    let print = footprints[i];
    if (distance(print.xy, p) < 0.6 && print.w > 0.01) {
      let d = footprintDeformation(print, p);
      total.offset += d.offset;
      total.slope += d.slope;
    }
  }
  return total;
}

fn rippleSlope(p: vec2f, steepness: f32, viewDistance: f32) -> vec2f {
  let fade = (1.0 - smoothstep(0.2, 0.55, steepness)) * (1.0 - smoothstep(15.0, 70.0, viewDistance));
  if (fade <= 0.0) {
    return vec2f(0.0);
  }
  let bend = 6.0 * gradientNoise(p * 0.09, SEED + 9u) + 2.6 * gradientNoise(p * 0.37, SEED + 10u) + 0.8 * gradientNoise(p * 1.3, SEED + 12u);
  let phase = dot(p, WIND) * RIPPLE_FREQUENCY + bend;
  let profile = cos(phase) + 0.45 * cos(2.0 * phase + 0.6);
  return WIND * profile * RIPPLE_FREQUENCY * 0.003 * fade * (0.6 + 0.4 * gradientNoise(p * 0.2, SEED + 13u));
}

fn walkerShadow(p: vec2f) -> f32 {
  let base = frame.walker.xz;
  let reach = frame.walkerShadow.z;
  let direction = frame.walkerShadow.xy;
  let t = clamp(dot(p - base, direction), 0.0, reach);
  let gap = distance(p, base + direction * t);
  let along = t / max(reach, 0.001);
  let width = mix(0.16, 0.05, along);
  return mix(mix(0.2, 0.55, along), 1.0, smoothstep(width * 0.4, width * 1.5, gap));
}

fn glitter(p: vec2f, view: vec3f, lit: f32, viewDistance: f32) -> f32 {
  let cell = vec2i(floor(p * 55.0));
  let h = hash2(cell, SEED + 11u);
  let r = f32(h & 0xffffu) / 65535.0;
  let facet = normalize(vec3f(f32((h >> 16u) & 0xffu) / 255.0 - 0.5, 1.0, f32(h >> 24u) / 255.0 - 0.5));
  let flash = fract(r + dot(view, facet) * 9.0);
  return smoothstep(0.985, 1.0, flash) * lit * (1.0 - smoothstep(4.0, 22.0, viewDistance));
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let p = in.world.xz;
  let toCamera = frame.camera.xyz - in.world;
  let viewDistance = length(toCamera);
  let view = toCamera / viewDistance;
  let eps = clamp(viewDistance * 0.002, 0.03, 3.0);
  let h0 = height(p, SEED);
  let base = vec2f(height(p + vec2f(eps, 0.0), SEED) - h0, height(p + vec2f(0.0, eps), SEED) - h0) / eps;
  let prints = footprintField(p);
  let slope = base + prints.slope + rippleSlope(p, length(base), viewDistance);
  let normal = normalize(vec3f(-slope.x, 1.0, -slope.y));

  let sun = frame.sun.xyz;
  let lambert = max((dot(normal, sun) + 0.04) / 1.04, 0.0);
  let shade = smoothstep(0.0, 1.0, in.light) * walkerShadow(p);
  let lit = lambert * shade;
  let halfway = normalize(sun + view);
  let sheen = pow(max(dot(normal, halfway), 0.0), 18.0) * 0.12 * shade;
  let hollow = clamp(1.0 + prints.offset * 9.0, 0.55, 1.0);
  let contact = 1.0 - 0.45 * exp(-dot(p - frame.walker.xz, p - frame.walker.xz) / 0.25);

  let albedo = vec3f(0.78, 0.7, 0.6);
  let ambient = albedo * (0.025 + 0.03 * normal.y) * hollow * contact;
  let direct = albedo * SUN_COLOR * frame.sun.w * lit * hollow;
  let sparkle = vec3f(glitter(p, view, lit, viewDistance) * 3.0);
  let color = (ambient + direct + SUN_COLOR * sheen + sparkle) * horizonFade(viewDistance);
  return vec4f(tonemap(color) + grain(in.clip.xy, frame.screen.z), 1.0);
}
`;
}
