/** @central The look of the ships. The hull is built from the list of prisms with no vertex data, lit by the lights of space, the air below and its own engines. Each flame is a ball at the nozzle and a thin ribbon of light along the path that nozzle has just flown, so it bends and twists with the ship, white at the core and red at the end, brighter the faster the ship, never thinner than a pixel. The drag blurs each ship along its flight, more the faster it crosses the picture. */
import { FLOCK, TRAIL_LIGHT } from '../../life/index.ts';
import { SHIP_FLAMES, SHIP_PAINTS } from '../../world/ship.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { PIXEL_ANGLE_WGSL } from './pixel-angle.wgsl.ts';
import { COVER_WGSL } from './screen.wgsl.ts';
import { spaceLightWgsl } from './space-light.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const MOST_SHIPS = 16;

export const SHIP_LOOK = {
  glowsWithSpeed: [0.6, 2],
  beamHalfWidth: 1.3,
  ballHalfWidth: 1.6,
  corePixels: 0.75,
  flameLight: 5,
  nozzleLight: 5,
  engineLight: 9,
  shutterSeconds: 0.045,
  dragTaps: 14,
  trailFades: 0.75,
} as const;

const paints = Object.values(SHIP_PAINTS);
const FLAMES_WGSL = `const FLAMES = array<vec3f, ${SHIP_FLAMES.length}>(${SHIP_FLAMES.map(vec3).join(', ')});`;

const POSES_WGSL = `
struct ShipPose {
  frame: mat4x4f,
  velocity: vec4f,
}
@group(1) @binding(0) var<storage, read> poses: array<ShipPose>;
`;

export function shipWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${spaceLightWgsl()}
${POSES_WGSL}
struct Prism {
  start: vec4f,
  stop: vec4f,
  rest: vec4f,
}
@group(1) @binding(1) var<storage, read> prisms: array<Prism>;
override sides: u32 = 4u;
override shapeCount: u32 = 1u;
const TURN = 6.2831853;
${FLAMES_WGSL}
const COLORS = array<vec3f, ${paints.length}>(${paints.map(({ color }) => vec3(color)).join(', ')});
const LOOKS = array<vec2f, ${paints.length}>(${paints.map(({ gloss, glow }) => `vec2f(${f(gloss)}, ${f(glow)})`).join(', ')});

struct PrismOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) edges: vec4f,
  @location(3) @interpolate(flat) paint: u32,
  @location(4) @interpolate(flat) ship: u32,
}

struct Corner {
  side: u32,
  end: f32,
  across: f32,
  onSide: bool,
}

fn cornerOf(index: u32) -> Corner {
  let onSides = sides * 6u;
  if (index < onSides) {
    let step = index % 6u;
    let next = step == 1u || step == 2u || step == 4u;
    let far = step == 2u || step == 4u || step == 5u;
    return Corner(index / 6u + select(0u, 1u, next), select(0.0, 1.0, far), select(0.0, 1.0, next), true);
  }
  let capIndex = index - onSides;
  let capVertices = (sides - 2u) * 3u;
  let far = capIndex >= capVertices;
  let inCap = capIndex % capVertices;
  let point = select(2u - inCap % 3u, inCap % 3u, far);
  return Corner(select(inCap / 3u + point, 0u, point == 0u), select(0.0, 1.0, far), 0.0, false);
}

@vertex
fn prismVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> PrismOut {
  let prism = prisms[instance % shapeCount];
  let ship = instance / shapeCount;
  let corner = cornerOf(index);
  let along = prism.stop.xyz - prism.start.xyz;
  let u = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), prism.rest.z > 0.5);
  let v = normalize(cross(along, u));
  let angle = (f32(corner.side) + 0.5) * TURN / f32(sides);
  let around = vec2f(cos(angle), sin(angle)) / cos(TURN * 0.5 / f32(sides));
  let half = mix(vec2f(prism.start.w, prism.rest.x), vec2f(prism.stop.w, prism.rest.y), corner.end);
  let local = mix(prism.start.xyz, prism.stop.xyz, corner.end) + u * around.x * half.x + v * around.y * half.y;
  let far = length(along);
  let wide = 2.0 * select(half.x, half.y, (corner.side + u32(corner.across)) % 2u == 1u);
  var out: PrismOut;
  out.world = (poses[ship].frame * vec4f(local, 1.0)).xyz;
  out.clip = frame.viewProjection * vec4f(out.world, 1.0);
  out.local = local;
  out.edges = vec4f(1.0);
  if (corner.onSide && sides == 4u) {
    out.edges = vec4f(corner.end * far, (1.0 - corner.end) * far, corner.across * wide, (1.0 - corner.across) * wide);
  }
  out.paint = u32(prism.rest.w);
  out.ship = ship;
  return out;
}

fn engineLight(at: vec3f, n: vec3f) -> vec3f {
  var sum = 0.0;
  for (var i = 0u; i < ${SHIP_FLAMES.length}u; i++) {
    let to = FLAMES[i] - vec3f(0.0, 0.0, 0.5) - at;
    let far = dot(to, to);
    sum += max(dot(n, to) / sqrt(far) + 0.25, 0.0) / (0.35 + far);
  }
  return vec3f(1.0, 0.13, 0.035) * sum * ${f(SHIP_LOOK.engineLight)};
}

@fragment
fn prismFragment(in: PrismOut) -> @location(0) vec4f {
  let look = normalize(frame.camera.xyz - in.world);
  let slope = normalize(cross(dpdx(in.world), dpdy(in.world)));
  let pixel = max(length(fwidth(in.local)), 0.004);
  if (cutAway(in.world)) {
    discard;
  }
  let n = slope * sign(dot(slope, look));
  let gloss = LOOKS[in.paint].x;
  let up = normalize(in.world);
  let light = spaceLightAt(in.world);
  let sun = frame.sun.xyz;

  let nearest = min(min(in.edges.x, in.edges.y), min(in.edges.z, in.edges.w));
  let worn = 1.0 - smoothstep(0.02, 0.02 + pixel, nearest);
  let tile = vec2f(in.local.z / 0.9 + step(0.0, in.local.x) * 0.3, in.local.x / 0.7);
  let detail = 1.0 - smoothstep(0.08, 0.3, pixel);
  let toSeam = abs(fract(tile) - 0.5) * vec2f(0.9, 0.7);
  let seam = (1.0 - smoothstep(0.012, 0.012 + pixel, min(toSeam.x, toSeam.y))) * detail;
  let patchwork = fract(sin(dot(floor(tile), vec2f(12.99, 78.23))) * 43758.5);
  let base = COLORS[in.paint] * (1.0 - 0.55 * seam) * mix(1.0, 0.72 + 0.56 * patchwork, detail);

  let air = skyAmbient(up, sun) * (1.1 - 0.5 * dot(n, up));
  let direct = light.sun * max(dot(n, sun), 0.0) + light.saturn * towardLight(n, SPACE_TO_SATURN) + light.hole * towardLight(n, SPACE_TO_HOLE);
  let shine = pow(max(dot(reflect(-look, n), sun), 0.0), 40.0) * gloss * 0.8 + 0.12 * worn * max(dot(n, sun), 0.0);
  let edge = pow(max(1.0 - max(dot(n, look), 0.0), 0.0), 4.0) * gloss * 0.4;
  let localNormal = normalize((transpose(poses[in.ship].frame) * vec4f(n, 0.0)).xyz);
  let heat = smoothstep(-4.2, -5.9, in.local.z);
  let hot = mix(COLORS[in.paint], vec3f(1.6, 0.12, 0.03), heat * 0.6) * LOOKS[in.paint].y * (0.35 + 0.65 * heat) * ${f(SHIP_LOOK.nozzleLight)};
  let lit = base * (direct + air + STARLIGHT) + light.sun * shine + (air + light.saturn) * edge + (base + 0.03) * engineLight(in.local, localNormal) + hot;
  return vec4f(lit, 1.0);
}
`;
}

export function flameWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${PIXEL_ANGLE_WGSL}
${POSES_WGSL}
${FLAMES_WGSL}
struct Passed {
  at: vec4f,
  side: vec4f,
  top: vec4f,
}
@group(1) @binding(1) var<storage, read> trails: array<Passed>;
const FLAMES_EACH = ${SHIP_FLAMES.length}u;
const SAMPLES = ${TRAIL_LIGHT.samples}u;
const RIBBON_VERTICES = (SAMPLES - 1u) * 6u;

struct FlameOut {
  @builtin(position) clip: vec4f,
  @location(0) at: vec2f,
  @location(1) halfWidth: f32,
  @location(2) pixel: f32,
  @location(3) @interpolate(flat) flicker: f32,
  @location(4) @interpolate(flat) isBall: f32,
}

fn nozzleAt(ship: u32, sample: u32, place: vec3f) -> vec3f {
  let passed = trails[ship * SAMPLES + sample];
  let nose = cross(passed.side.xyz, passed.top.xyz) / length(passed.side.xyz);
  return passed.at.xyz + passed.side.xyz * place.x + passed.top.xyz * place.y + nose * place.z;
}

fn across(along: vec3f, toEye: vec3f) -> vec3f {
  let side = cross(along, toEye);
  return side / max(length(side), 1e-5);
}

@vertex
fn flameVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> FlameOut {
  let ship = instance / FLAMES_EACH;
  let pose = poses[ship];
  let place = FLAMES[instance % FLAMES_EACH];
  let scale = length(pose.frame[2].xyz);
  let isBall = index >= RIBBON_VERTICES;
  let i = index % 6u;
  let sideways = select(-1.0, 1.0, i == 1u || i == 2u || i == 4u);
  let far = i == 2u || i == 4u || i == 5u;
  let sample = select(index / 6u + u32(far), 0u, isBall);
  let own = f32(instance) * 2.4;
  let seconds = frame.camera.w;
  let start = nozzleAt(ship, 0u, place);
  let middle = nozzleAt(ship, sample, place);
  let along = nozzleAt(ship, max(sample, 1u) - 1u, place) - nozzleAt(ship, min(sample + 1u, SAMPLES - 1u), place);
  let toEye = normalize(frame.camera.xyz - middle);
  let pixel = distance(middle, frame.camera.xyz) * pixelAngle() / scale;
  let halfWidth = max(select(${f(SHIP_LOOK.beamHalfWidth)}, ${f(SHIP_LOOK.ballHalfWidth)}, isBall), pixel * 3.0);
  let side = across(along, toEye);
  let rise = cross(side, toEye) * select(-1.0, 1.0, far);
  let world = middle + (side * sideways + select(vec3f(0.0), rise, isBall)) * halfWidth * scale;
  let pace = length(pose.velocity.xyz) / ${f(FLOCK.orbitSpeed)};
  var out: FlameOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (cutAway(start)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.at = vec2f(sideways, select(f32(sample) / f32(SAMPLES - 1u), select(-1.0, 1.0, far), isBall));
  out.halfWidth = halfWidth;
  out.pixel = pixel;
  out.flicker = (1.0 + 0.05 * sin(seconds * 71.0 + own) + 0.04 * sin(seconds * 113.0 + own * 3.0)) * clamp(pace, ${f(SHIP_LOOK.glowsWithSpeed[0])}, ${f(SHIP_LOOK.glowsWithSpeed[1])});
  out.isBall = f32(isBall);
  return out;
}

fn thread(r: f32, wide: f32, pixel: f32) -> f32 {
  let shown = max(wide, pixel * ${f(SHIP_LOOK.corePixels)});
  return exp(-pow(max(r / shown, 0.0), 2.0)) * wide / shown;
}

@fragment
fn flameFragment(in: FlameOut) -> @location(0) vec4f {
  let power = in.flicker * ${f(SHIP_LOOK.flameLight)};
  if (in.isBall > 0.5) {
    let away = length(in.at);
    let r = away * in.halfWidth;
    let rim = 1.0 - smoothstep(0.55, 1.0, away);
    let shown = max(0.3, in.pixel);
    let ball = exp(-pow(max(r / shown, 0.0), 4.0)) * 0.09 / (shown * shown);
    let halo = rim * 0.035 / (0.05 + r * r);
    return vec4f((vec3f(5.0, 3.4, 2.7) * ball + vec3f(2.2, 0.3, 0.1) * halo) * power, min(ball, 1.0) * 0.8);
  }
  let r = abs(in.at.x) * in.halfWidth;
  let along = in.at.y;
  let fade = pow(max(1.0 - along, 0.0), 1.7);
  let core = thread(r, mix(0.085, 0.05, along), in.pixel) * fade;
  let sheath = thread(r, mix(0.19, 0.13, along), in.pixel) * pow(max(1.0 - along, 0.0), 1.1);
  let halo = exp(-r * 4.5) * (1.0 - smoothstep(0.6, 1.0, abs(in.at.x))) * fade;
  let hot = mix(vec3f(4.6, 3.6, 3.1), vec3f(3.4, 0.16, 0.06), smoothstep(0.1, 0.75, along));
  let color = hot * core + vec3f(2.4, 0.11, 0.03) * sheath + vec3f(0.55, 0.05, 0.03) * halo;
  return vec4f(color * power, clamp(core * 0.7 + sheath * 0.35, 0.0, 1.0));
}
`;
}

export function shipDragWgsl(): string {
  return `
struct Motion {
  place: vec4f,
  moved: vec4f,
}
@group(0) @binding(0) var<uniform> motions: array<Motion, ${MOST_SHIPS}>;
@group(0) @binding(1) var ships: texture_2d<f32>;
@group(0) @binding(2) var smoothSampler: sampler;
@group(0) @binding(3) var sceneDepth: texture_depth_2d;
@group(0) @binding(4) var spaceDepth: texture_depth_2d;
${COVER_WGSL}
struct Drag {
  moved: vec2f,
  depth: f32,
}

fn dragAt(ndc: vec2f, aspect: f32) -> Drag {
  var moved = vec2f(0.0);
  var total = 0.0;
  var closest = 1e9;
  var depth = 0.0;
  for (var i = 0; i < ${MOST_SHIPS}; i++) {
    let place = motions[i].place;
    if (place.z < 0.0) {
      continue;
    }
    let away = length((ndc - place.xy) * vec2f(aspect, 1.0)) / place.w;
    let weight = 1.0 / (0.01 + away * away * away * away);
    moved += motions[i].moved.xy * weight;
    total += weight;
    if (away < closest) {
      closest = away;
      depth = place.z;
    }
  }
  return Drag(moved / max(total, 1e-6), depth);
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(ships));
  let uv = clip.xy / size;
  let drag = dragAt(uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), size.x / size.y);
  let pixel = vec2i(clip.xy);
  if (max(textureLoad(sceneDepth, pixel, 0), textureLoad(spaceDepth, pixel, 0)) > drag.depth) {
    discard;
  }
  let step = drag.moved * vec2f(0.5, -0.5);
  let start = fract(52.9829189 * fract(dot(clip.xy, vec2f(0.06711056, 0.00583715))));
  var sum = vec4f(0.0);
  var total = 0.0;
  for (var i = 0; i < ${SHIP_LOOK.dragTaps}; i++) {
    let t = (f32(i) + start) / ${SHIP_LOOK.dragTaps}.0;
    let weight = 1.0 - ${f(SHIP_LOOK.trailFades)} * t;
    sum += textureSampleLevel(ships, smoothSampler, uv + step * t, 0.0) * weight;
    total += weight;
  }
  return sum / total;
}
`;
}
