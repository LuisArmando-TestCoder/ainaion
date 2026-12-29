/** @central Draws the night butterflies: two flat wings that beat about the body, and a soft halo that faces the viewer. They glow once the sun is down; the wings also cover what is behind them, so a colour stays itself in front of a bright sky, and the air dims a far flock. A butterfly too far away for its wings to be told apart keeps a few pixels and melts into a soft spark, so a distant flock shimmers instead of flickering. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { NIGHTWINGS, nightwingColours } from '../../world/nightwings.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { WING_FLIGHT_WGSL } from './wing-shape.wgsl.ts';

export const NIGHTWING_LOOK = {
  span: 0.3,
  chord: 0.22,
  smallest: 0.75,
  leastAngle: 0.0055,
  farFades: 0.35,
  brightness: 3.2,
  haloReach: 2.2,
  haloLight: 0.16,
  beatsPerSecond: 3.6,
  beatSwing: 1.15,
  beatRaise: 0.3,
  bobs: 0.12,
  fadeStart: 170,
  fadeEnd: 230,
  covers: 1,
  airMetres: 420,
} as const;

export const NIGHTWING_VERTICES = 18;

const LOOK = NIGHTWING_LOOK;
const TAU = 2 * Math.PI;
const COLOURS = nightwingColours();

export function nightwingWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${WING_FLIGHT_WGSL}

struct Nightwing {
  place: vec4f,
  ahead: vec4f,
}

@group(1) @binding(0) var<storage, read> nightwings: array<Nightwing>;

const HEART = ${vec3(COLOURS.heart)};
const RIM = ${vec3(COLOURS.rim)};
const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

struct NightwingOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) isWing: f32,
  @location(2) @interpolate(flat) bright: f32,
  @location(3) @interpolate(flat) far: f32,
}

@vertex
fn nightwingVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> NightwingOut {
  let fly = nightwings[instance];
  let own = fly.place.w;
  let up = normalize(fly.place.xyz);
  let time = frame.camera.w;
  let nose = fly.ahead.xyz;
  let right = normalize(cross(nose + up * 0.001, up));
  let level = cross(up, right);
  let ahead = normalize(level + up * clamp(dot(nose, up), -0.7, 0.7));
  let wings = Wings(ahead, right, cross(right, ahead));
  let beat = sin(wingBeat(time, ${f(LOOK.beatsPerSecond * TAU)}, own, ${f(17 * TAU)}));
  let raised = ${f(LOOK.beatRaise)} + ${f(LOOK.beatSwing)} * beat;
  let centre = fly.place.xyz - up * beat * ${f(LOOK.bobs)};
  let away = distance(centre, frame.camera.xyz);
  let size = mix(${f(LOOK.smallest)}, 1.0, fly.ahead.w);
  let widened = max(1.0, away * ${f(LOOK.leastAngle)} / (${f(LOOK.span)} * size));
  let night = 1.0 - smoothstep(${f(NIGHTWINGS.fullBelowSun)}, ${f(NIGHTWINGS.showsBelowSun)}, dot(frame.sun.xyz, up));
  let reach = 1.0 - smoothstep(${f(LOOK.fadeStart)}, ${f(LOOK.fadeEnd)}, away);
  let corner = CORNERS[vertex % 6u];
  let part = vertex / 6u;
  var out: NightwingOut;
  var world: vec3f;
  if (part == 0u) {
    let toEye = (frame.camera.xyz - centre) / max(away, 0.001);
    let across = normalize(cross(up, toEye));
    world = centre + (across * corner.x + cross(toEye, across) * corner.y) * ${f(LOOK.span * LOOK.haloReach)} * size * sqrt(widened);
    out.local = corner;
  } else {
    let side = select(-1.0, 1.0, part == 1u);
    let local = vec2f(corner.x * 0.5 + 0.5, corner.y);
    world = centre + onWing(wings, side, raised, local.y * ${f(LOOK.chord)}, local.x * ${f(LOOK.span)}) * size * widened;
    out.local = local;
  }
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (night * reach < 0.01 || cutAway(centre)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.isWing = select(1.0, 0.0, part == 0u);
  out.bright = night * reach * exp(-away / ${f(LOOK.airMetres)}) / pow(max(widened, 0.0), ${f(LOOK.farFades)});
  out.far = smoothstep(1.3, 2.6, widened);
  return out;
}

fn wingEdge(p: vec2f) -> f32 {
  let fore = p - vec2f(0.5, 0.36);
  let hind = p - vec2f(0.36, -0.44);
  let foreTurned = vec2f(fore.x * 0.83 + fore.y * 0.56, fore.y * 0.83 - fore.x * 0.56);
  return min(length(foreTurned / vec2f(0.58, 0.4)), length(hind / vec2f(0.4, 0.46)));
}

@fragment
fn nightwingFragment(in: NightwingOut) -> @location(0) vec4f {
  let edge = wingEdge(in.local);
  let blur = max(fwidth(edge), 0.02);
  if (in.isWing < 0.5) {
    let fall = max(1.0 - length(in.local), 0.0);
    return vec4f(mix(HEART, RIM, fall * 0.6) * in.bright * fall * fall * fall * ${f(LOOK.haloLight * LOOK.brightness)}, 0.0);
  }
  let shape = 1.0 - smoothstep(1.0 - blur, 1.0, edge);
  let vein = wingVein(vec2f(in.local.y, in.local.x + 0.03), 2.6, 0.0, 0.16);
  let band = smoothstep(0.45, 0.8, edge) * (1.0 - smoothstep(0.86, 0.96, edge));
  let painted = mix(HEART * mix(0.35, 0.8, vein), RIM, band);
  let spark = max(1.0 - length(in.local - vec2f(0.35, 0.0)), 0.0);
  let near = painted * shape;
  let far = mix(HEART, RIM, 0.45) * spark;
  let cover = mix(shape, spark, in.far) * min(in.bright, 1.0) * ${f(LOOK.covers)};
  return vec4f(mix(near, far, in.far) * in.bright * ${f(LOOK.brightness)}, cover);
}
`;
}
