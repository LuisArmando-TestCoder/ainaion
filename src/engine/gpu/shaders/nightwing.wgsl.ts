/** @central Draws the night butterflies: two flat wings that beat about the body, or open and close slowly on a perch, and a soft halo that faces the viewer. A dancer flies slow loops over its perch, worked out here from the time alone, so a sleeping flock still costs the processor nothing. They glow once the sun is down; the wings also cover what is behind them, so a colour stays itself in front of a bright sky, and the air dims a far flock. A butterfly too far away for its wings to be told apart keeps a few pixels and melts into a soft spark, so a distant flock shimmers instead of flickering. */
import { NIGHTWINGS, nightwingColours } from '../../world/nightwings.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const NIGHTWING_LOOK = {
  span: 0.17,
  chord: 0.13,
  smallest: 0.75,
  leastAngle: 0.0045,
  farFades: 0.35,
  brightness: 3.2,
  haloReach: 3.4,
  haloLight: 0.3,
  beatsPerSecond: 6.5,
  beatSwing: 1.05,
  beatRaise: 0.25,
  restSeconds: 3.6,
  restSwing: 0.42,
  restRaise: 0.72,
  bobs: 0.07,
  dancePace: 0.5,
  fadeStart: 260,
  fadeEnd: 380,
  covers: 1,
  airMetres: 420,
} as const;

export const NIGHTWING_VERTICES = 18;

const LOOK = NIGHTWING_LOOK;
const TAU = 2 * Math.PI;
const COLOURS = nightwingColours();

export function nightwingWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}

struct Nightwing {
  place: vec4f,
  ahead: vec4f,
  traits: vec4f,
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

fn danceAt(time: f32, height: f32, own: f32, up: vec3f) -> vec3f {
  let east = normalize(cross(up, vec3f(0.31, 0.83, 0.47)));
  let north = cross(up, east);
  let turn = time * ${f(LOOK.dancePace)} * (0.8 + 0.6 * own) + own * 60.0;
  let wide = ${f(NIGHTWINGS.danceWidth / Math.SQRT2)} * smoothstep(${f(NIGHTWINGS.danceWidensFrom)}, ${f(NIGHTWINGS.dances[0])}, height);
  return up * height * (1.0 + ${f(NIGHTWINGS.danceDips)} * sin(turn * 0.9 + own * 31.0)) + (east * sin(turn * 2.3) + north * cos(turn * 1.7 + own * 13.0)) * wide;
}

@vertex
fn nightwingVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> NightwingOut {
  let fly = nightwings[instance];
  let own = fly.place.w;
  let up = normalize(fly.place.xyz);
  let time = frame.camera.w;
  let height = fly.traits.x;
  let airy = smoothstep(0.0, 1.0, height);
  let calm = fly.ahead.w * (1.0 - airy);
  let danced = danceAt(time, height, own, up);
  let swaying = danceAt(time + 0.05, height, own, up) - danced;
  let nose = mix(fly.ahead.xyz, normalize(swaying + fly.ahead.xyz * 0.0001), airy * fly.ahead.w);
  let right = normalize(cross(nose + up * 0.001, up));
  let level = cross(up, right);
  let ahead = normalize(level + up * clamp(dot(nose, up), -0.7, 0.7) * (1.0 - calm));
  let above = cross(right, ahead);
  let beat = sin((time * ${f(LOOK.beatsPerSecond)} * (0.8 + 0.4 * own) + own * 17.0) * ${f(TAU)});
  let breath = sin((time / ${f(LOOK.restSeconds)} * (0.7 + 0.6 * own) + own * 11.0) * ${f(TAU)});
  let raised = mix(${f(LOOK.beatRaise)} + ${f(LOOK.beatSwing)} * beat, ${f(LOOK.restRaise)} + ${f(LOOK.restSwing)} * breath, calm);
  let centre = fly.place.xyz + danced - up * beat * ${f(LOOK.bobs)} * (1.0 - calm);
  let away = distance(centre, frame.camera.xyz);
  let size = mix(${f(LOOK.smallest)}, 1.0, fly.traits.y);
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
    let outward = right * side * cos(raised) + above * sin(raised);
    let local = vec2f(corner.x * 0.5 + 0.5, corner.y);
    world = centre + (outward * local.x * ${f(LOOK.span)} + ahead * local.y * ${f(LOOK.chord)}) * size * widened;
    out.local = local;
  }
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (night * reach < 0.01 || cutAway(centre)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.isWing = select(1.0, 0.0, part == 0u);
  out.bright = night * reach * exp(-away / ${f(LOOK.airMetres)}) / pow(max(widened, 0.0), ${f(LOOK.farFades)});
  out.far = smoothstep(1.0, 2.0, widened);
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
  let vein = smoothstep(0.0, 0.16, abs(fract(atan2(in.local.y, in.local.x + 0.08) * 2.6) - 0.5));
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
