/** @central Draws the flakes of the falling snow. A flake near the eye is a small six-armed star that sways and tumbles; one too far for its arms to be told apart melts into a soft dot of the same light. At midnight a flake takes the palest ink of the place, like everything else. A flake is there only as far as the ground below it is cold enough for snow, so the fall thins out toward the edge of the snow. */
import { SNOWFALL } from '../../world/snowfall.ts';
import { biomeWgsl } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const SNOWFALL_LOOK = {
  smallest: 0.013,
  largest: 0.034,
  leastAngle: 0.0017,
  thinning: 0.9,
  sways: 0.14,
  swaysPerSecond: 0.35,
  turnsPerSecond: 0.22,
  flattest: 0.35,
  hiddenNearEye: 0.35,
  clearOfEye: 1.1,
  fadesFrom: 0.68,
  white: [0.82, 0.88, 1],
  sunShare: 0.3,
  midnightLight: 1.1,
  armWidth: 0.09,
  twigWidth: 0.07,
  softPixels: 2.5,
  starPixels: 5,
} as const;

export const FLAKE_VERTICES = 6;
export const FLAKE_LAYER_STRIDE = 65536;

const LOOK = SNOWFALL_LOOK;
const LAYERS = SNOWFALL.layers;

export function snowfallWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${biomeWgsl(seed)}
${SCATTER_HELPERS_WGSL}

@group(1) @binding(0) var<uniform> drifts: array<vec4f, ${LAYERS.length}>;

const TURN = 6.2831853;
const SIDES = array<f32, ${LAYERS.length}>(${LAYERS.map(({ side }) => f(side)).join(', ')});
const CORNERS = array<vec2f, ${FLAKE_VERTICES}>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

struct FlakeOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) light: vec3f,
  @location(2) @interpolate(flat) cover: f32,
  @location(3) @interpolate(flat) star: f32,
}

fn snowfallAt(direction: vec3f, groundHeight: f32) -> f32 {
  return smoothstep(SNOW_LATITUDE, SNOW_LATITUDE + SNOW_BAND, warmedByMount(direction) + coldnessAt(direction, groundHeight));
}

@vertex
fn flakeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> FlakeOut {
  let layer = instance / ${FLAKE_LAYER_STRIDE}u;
  let side = SIDES[layer];
  let eye = frame.camera.xyz;
  let place = hash3(vec3i(i32(instance), 7, 23), SEED);
  let traits = hash3(vec3i(i32(instance), 11, 31), SEED);
  let start = vec3f(unitOf(place), unitOf(place >> 16u), unitOf(traits)) * side;
  let own = unitOf(traits >> 16u);
  let other = fract(own * 17.0 + unitOf(place));
  let hung = start + drifts[layer].xyz - eye;
  let fromEye = hung - side * floor(hung / side + 0.5);
  let up = normalize(eye + fromEye);
  let basis = tangentBasis(up);
  let sway = (frame.camera.w * ${f(LOOK.swaysPerSecond)} * (0.6 + 0.8 * own) + other) * TURN;
  let centre = eye + fromEye + (basis[0] * sin(sway) + basis[1] * cos(sway * 0.77)) * ${f(LOOK.sways)};
  let away = distance(centre, eye);
  let groundHeight = terrainHeight(up);
  let falls = other < snowfallAt(up, groundHeight);
  let isInAir = length(centre) > max(PLANET_RADIUS + groundHeight, SEA_RADIUS) && length(eye) > SEA_RADIUS;
  let shows = smoothstep(${f(LOOK.hiddenNearEye)}, ${f(LOOK.clearOfEye)}, away) * (1.0 - smoothstep(${f(LOOK.fadesFrom / 2)}, 0.5, length(fromEye) / side));
  let size = mix(${f(LOOK.smallest)}, ${f(LOOK.largest)}, own * own);
  let shown = max(size, away * ${f(LOOK.leastAngle)});
  let toEye = (eye - centre) / max(away, 0.001);
  let across = normalize(cross(up, toEye) + vec3f(1e-6, 0.0, 0.0));
  let upward = cross(toEye, across);
  let corner = CORNERS[vertex];
  let spin = (frame.camera.w * ${f(LOOK.turnsPerSecond)} * (own - 0.5) * 2.0 + other) * TURN;
  let flat = mix(${f(LOOK.flattest)}, 1.0, abs(cos(sway * 0.6 + own * 9.0)));
  let turned = vec2f(corner.x * cos(spin) - corner.y * sin(spin) * flat, corner.x * sin(spin) + corner.y * cos(spin) * flat);
  let day = smoothstep(-0.12, 0.35, dot(up, frame.sun.xyz));
  var out: FlakeOut;
  out.clip = frame.viewProjection * vec4f(centre + (across * turned.x + upward * turned.y) * shown, 1.0);
  if (!falls || !isInAir || shows < 0.01 || cutAway(centre)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.local = corner;
  let daylit = ${vec3(LOOK.white)} * (skyAmbient(up, frame.sun.xyz) + SUN_COLOR * frame.sun.w * ${f(LOOK.sunShare)} * day);
  out.light = mix(daylit, frame.midnightPale.rgb * ${f(LOOK.midnightLight)}, frame.midnightDark.w);
  out.cover = shows * pow(max(size / shown, 0.0), ${f(LOOK.thinning)});
  let pixels = shown / max(away, 0.001) * abs(frame.screen.y) * 0.5 * length(vec3f(frame.viewProjection[0].y, frame.viewProjection[1].y, frame.viewProjection[2].y));
  out.star = smoothstep(${f(LOOK.softPixels)}, ${f(LOOK.starPixels)}, pixels);
  return out;
}

fn nearLine(p: vec2f, halfWidth: f32, blur: f32) -> f32 {
  return 1.0 - smoothstep(halfWidth, halfWidth + blur, abs(p.y));
}

fn starOf(p: vec2f, blur: f32) -> f32 {
  let away = length(p);
  let sixth = TURN / 6.0;
  let turned = atan2(p.y, p.x);
  let angle = abs(turned - sixth * floor(turned / sixth + 0.5));
  let arm = vec2f(cos(angle), sin(angle)) * away;
  let within = 1.0 - smoothstep(0.92 - blur, 0.92, away);
  var cover = nearLine(arm, ${f(LOOK.armWidth)}, blur);
  for (var twig = 0; twig < 2; twig++) {
    let bud = arm - vec2f(0.34 + 0.27 * f32(twig), 0.0);
    let along = vec2f(bud.x * 0.5 + bud.y * 0.866, bud.y * 0.5 - bud.x * 0.866);
    let long = 0.32 - 0.1 * f32(twig);
    cover = max(cover, nearLine(along, ${f(LOOK.twigWidth)}, blur) * step(0.0, along.x) * (1.0 - smoothstep(long - blur, long, along.x)));
  }
  return cover * within;
}

@fragment
fn flakeFragment(in: FlakeOut) -> @location(0) vec4f {
  let away = length(in.local);
  let blur = clamp(fwidth(in.local.x) + fwidth(in.local.y), 0.02, 0.6);
  let soft = 1.0 - smoothstep(0.35, 1.0, away);
  let cover = mix(soft, max(starOf(in.local, blur), soft * 0.3), in.star) * in.cover;
  return vec4f(in.light * cover, cover);
}
`;
}
