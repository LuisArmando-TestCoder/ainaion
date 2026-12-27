/** @central Draws the red butterflies. The vertex shader flies each one along its stretch of path, turns it the way it moves and beats its two wings about the body; the fragment shader cuts the wings out of their squares and lights them from within. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { BUTTERFLIES as B } from '../../world/butterflies.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const BUTTERFLY_VERTICES = 12;

export const BUTTERFLY_LOOK = {
  deep: [0.5, 0.0015, 0.008],
  bright: [1, 0.012, 0.03],
  heart: [0.9, 0.12, 0.05],
  edge: 0.16,
  veins: 7,
} as const;

const TAU = Math.PI * 2;

export function butterflyWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
struct Butterfly {
  knots: array<vec4f, ${B.knots}>,
}

@group(1) @binding(0) var<storage, read> butterflies: array<Butterfly>;

struct ButterflyOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) wing: vec2f,
  @location(2) @interpolate(flat) light: f32,
}

const CORNERS = array<vec2f, 6>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0));

fn alongPath(which: u32, share: f32) -> vec3f {
  let place = clamp(share, 0.0, 0.9999) * ${f(B.knots - 3)};
  let first = u32(place);
  let t = place - floor(place);
  let s = 1.0 - t;
  let a = butterflies[which].knots[first].xyz;
  let b = butterflies[which].knots[first + 1u].xyz;
  let c = butterflies[which].knots[first + 2u].xyz;
  let d = butterflies[which].knots[first + 3u].xyz;
  return (a * s * s * s + b * (3.0 * t * t * t - 6.0 * t * t + 4.0) + c * (-3.0 * t * t * t + 3.0 * t * t + 3.0 * t + 1.0) + d * t * t * t) / 6.0;
}

fn flownTo(which: u32, seconds: f32) -> vec3f {
  let own = vec4f(butterflies[which].knots[0].w, butterflies[which].knots[1].w, butterflies[which].knots[2].w, butterflies[which].knots[3].w);
  let turn = seconds * ${f(B.laps)} * (0.65 + 0.7 * own.x) + own.y * ${f(TAU)};
  let ground = alongPath(which, 0.5 - 0.5 * cos(turn));
  let up = normalize(ground);
  let path = butterflies[which].knots[${B.knots - 1}].xyz - butterflies[which].knots[0].xyz;
  let aside = normalize(cross(path, up));
  let sway = ${f(B.sway)} * (sin(turn) * (0.4 + 0.6 * own.z) + 0.4 * sin(seconds * (1.3 + own.w) + own.y * 40.0));
  let height = mix(${f(B.lowest)}, ${f(B.highest)}, own.z * own.w + 0.3 * own.x) + ${f(B.bob)} * (sin(seconds * (2.1 + own.w) + own.x * 30.0) + 0.5 * sin(seconds * 5.3 + own.z * 30.0));
  let place = ground + aside * sway + up * height;
  let apart = place - (frame.centre.xyz + up * 1.0);
  let away = max(length(apart), 1e-3);
  let startled = max(1.0 - away / ${f(B.startledWithin)}, 0.0);
  return place + (apart / away + up * 0.8) * startled * startled * ${f(B.startledWithin)};
}

@vertex
fn butterflyVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) which: u32) -> ButterflyOut {
  var out: ButterflyOut;
  out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  let metres = distance(butterflies[which].knots[2].xyz, frame.camera.xyz);
  if (metres > ${f(B.fadeEnd + 10)}) {
    return out;
  }
  let seconds = frame.camera.w;
  let own = butterflies[which].knots[4].w;
  let centre = flownTo(which, seconds);
  let up = normalize(centre);
  let motion = flownTo(which, seconds + 0.08) - centre;
  let flat = motion - up * dot(motion, up) * 0.6;
  let ahead = normalize(flat + butterflies[which].knots[1].xyz * 1e-7);
  let aside = normalize(cross(ahead, up));
  let over = cross(aside, ahead);
  let beat = seconds * ${f(B.flapsPerSecond * TAU)} * (0.8 + 0.4 * own) + own * 50.0;
  let gliding = smoothstep(0.55, 0.9, sin(seconds * 0.9 + own * 70.0));
  let lift = mix(0.35 + 0.95 * sin(beat), 0.45, gliding);
  let side = select(-1.0, 1.0, vertex >= 6u);
  let corner = CORNERS[vertex % 6u];
  let away = distance(centre, frame.camera.xyz);
  let widened = max(1.0, away * ${f(B.leastAngle)} / ${f(B.wingSpan)}) * (0.75 + 0.5 * own);
  let outward = (aside * side * cos(lift) + over * sin(lift)) * corner.y * ${f(B.wingSpan)};
  let world = centre + (ahead * corner.x * ${f(B.halfLength)} + outward - over * 0.02 * sin(beat)) * widened;
  let shown = 1.0 - smoothstep(${f(B.fadeStart)}, ${f(B.fadeEnd)}, away);
  if (shown <= 0.0 || cutAway(centre) || openedAt(centre)) {
    return out;
  }
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.world = world;
  out.wing = corner;
  out.light = mix(${f(B.nightLight)}, ${f(B.dayLight)}, smoothstep(-0.1, 0.3, dot(up, frame.sun.xyz))) * shown;
  return out;
}

fn insideOval(at: vec2f, centre: vec2f, lean: vec2f, reach: vec2f) -> f32 {
  let off = at - centre;
  return 1.0 - length(vec2f(dot(off, lean), dot(off, vec2f(-lean.y, lean.x))) / reach);
}

@fragment
fn butterflyFragment(in: ButterflyOut) -> @location(0) vec4f {
  let fore = insideOval(in.wing, vec2f(0.36, 0.5), vec2f(0.5, 0.866), vec2f(0.58, 0.36));
  let hind = insideOval(in.wing, vec2f(-0.42, 0.36), vec2f(-0.6, 0.8), vec2f(0.46, 0.36));
  let inside = max(fore, hind);
  if (inside < 0.0 || cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let angle = atan2(in.wing.x, in.wing.y + 0.05);
  let vein = smoothstep(0.05, 0.22, abs(fract(angle * ${f(BUTTERFLY_LOOK.veins / Math.PI)}) - 0.5));
  let rim = smoothstep(0.0, ${f(BUTTERFLY_LOOK.edge)}, inside);
  let heart = pow(1.0 - clamp(length(in.wing), 0.0, 1.0), 2.0);
  let glow = mix(${vec3(BUTTERFLY_LOOK.deep)}, ${vec3(BUTTERFLY_LOOK.bright)}, vein) * mix(0.35, 1.0, rim) + ${vec3(BUTTERFLY_LOOK.heart)} * heart;
  return vec4f(glow * in.light, 1.0);
}
`;
}
