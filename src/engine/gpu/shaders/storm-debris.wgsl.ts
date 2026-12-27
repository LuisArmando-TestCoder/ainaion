/** @central Draws the storm's debris: every piece is one streak between where it is and where it was a moment ago, flown along the path that world/storm-debris.ts describes. Grains, leaves and petals cover what is behind them; sparks only add light. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { DEBRIS_VERTICES, STORM_DEBRIS as DEBRIS } from '../../world/storm-debris.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);

export function stormDebrisWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SCATTER_HELPERS_WGSL}

const TURN = 6.2831853;
const CORNERS = array<vec2f, ${DEBRIS_VERTICES}>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0));
const SPARKS = array<vec3f, 3>(vec3f(1.0, 0.25, 0.5), vec3f(0.3, 1.0, 0.55), vec3f(0.35, 0.55, 1.0));

struct DebrisOut {
  @builtin(position) clip: vec4f,
  @location(0) color: vec3f,
  @location(1) cover: f32,
  @location(2) local: vec2f,
}

struct Flight {
  bearing: f32,
  swirl: f32,
  height: f32,
}

fn placeOn(flight: Flight, share: f32) -> vec3f {
  let up = normalize(frame.tree.xyz);
  let basis = tangentBasis(up);
  let metres = mix(${f(DEBRIS.startsAt)}, ${f(DEBRIS.endsAt)}, 1.0 - pow(max(1.0 - share, 0.0), ${f(DEBRIS.outwardCurve)}));
  let angle = flight.bearing + flight.swirl * share;
  let direction = normalize(frame.tree.xyz + (basis[0] * cos(angle) + basis[1] * sin(angle)) * metres);
  let rise = sqrt(share) * pow(max(1.0 - share, 0.0), 1.5) * 2.3;
  return max(length(groundPoint(direction)), SEA_RADIUS) * direction + direction * (${f(DEBRIS.lowest)} + flight.height * rise);
}

fn tintOf(kind: f32, own: f32) -> vec3f {
  if (kind < ${f(DEBRIS.petalShare)}) {
    return mix(vec3f(0.72, 0.2, 0.34), vec3f(0.9, 0.52, 0.6), own);
  }
  if (kind < ${f(DEBRIS.petalShare + DEBRIS.leafShare)}) {
    return mix(vec3f(0.06, 0.14, 0.04), vec3f(0.22, 0.24, 0.07), own);
  }
  return mix(vec3f(0.24, 0.17, 0.1), vec3f(0.5, 0.37, 0.24), own);
}

@vertex
fn debrisVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> DebrisOut {
  let path = hash3(vec3i(i32(instance), 3, 11), SEED);
  let looks = hash3(vec3i(i32(instance), 5, 17), SEED);
  let pace = mix(${f(DEBRIS.quickestSeconds)}, ${f(DEBRIS.slowestSeconds)}, unitOf(path >> 3u));
  let share = fract(unitOf(looks >> 7u) + frame.camera.w / pace);
  let tall = unitOf(looks);
  let flight = Flight(unitOf(path) * TURN, (unitOf(path >> 11u) - 0.3) * ${f(DEBRIS.swirl)}, ${f(DEBRIS.highest)} * select(tall, tall * 0.12, unitOf(path >> 9u) < ${f(DEBRIS.lowShare)}));
  let own = unitOf(looks >> 13u);
  let isSpark = unitOf(looks >> 5u) < ${f(DEBRIS.sparkShare)};
  let streak = ${f(DEBRIS.streakSeconds)} / pace * select(1.0, ${f(DEBRIS.sparkStreak)}, isSpark);
  let head = placeOn(flight, share);
  let tail = placeOn(flight, max(0.0, share - streak));
  let along = head - tail;
  let toEye = normalize(frame.camera.xyz - head);
  let across = normalize(cross(along, toEye) + vec3f(1e-6, 0.0, 0.0));
  let tumble = 0.35 + 0.65 * abs(sin(frame.camera.w * mix(5.0, 13.0, own) + own * 40.0));
  let away = distance(frame.camera.xyz, head);
  let nearest = min(away, distance(frame.camera.xyz, tail));
  let appears = smoothstep(0.0, 0.05, share) * (1.0 - smoothstep(0.82, 1.0, share)) * smoothstep(${f(DEBRIS.fadesNearEye)}, ${f(DEBRIS.clearOfEye)}, nearest);
  let natural = select(mix(${f(DEBRIS.smallest)}, ${f(DEBRIS.largest)}, own * own) * tumble, ${f(DEBRIS.sparkWidth)}, isSpark) * appears;
  let shown = max(natural, away * 0.0009);
  let thin = min(1.0, natural / shown);
  let corner = CORNERS[vertex];
  let long = max(length(along), natural * 2.2) * normalize(along);
  let up = normalize(head);
  let day = smoothstep(-0.12, 0.35, dot(up, frame.sun.xyz));
  let lit = tintOf(unitOf(looks >> 10u), own) * (skyAmbient(up, frame.sun.xyz) + SUN_COLOR * frame.sun.w * 0.3 * day);
  var out: DebrisOut;
  out.clip = frame.viewProjection * vec4f(head - long * corner.y + across * corner.x * shown, 1.0);
  if (appears <= 0.01 || cutAway(head)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.color = select(lit * thin, SPARKS[instance % 3u] * ${f(DEBRIS.sparkLight)} * appears * thin * (1.0 - corner.y), isSpark);
  out.cover = select(thin, 0.0, isSpark);
  out.local = corner;
  return out;
}

@fragment
fn debrisFragment(in: DebrisOut) -> @location(0) vec4f {
  let along = in.local.y * 2.0 - 1.0;
  let leaf = 1.0 - along * along;
  let soft = 1.0 - smoothstep(0.6, 1.0, abs(in.local.x) / max(leaf, 0.02));
  if (soft <= 0.0) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(in.color, in.cover) * soft;
}
`;
}
