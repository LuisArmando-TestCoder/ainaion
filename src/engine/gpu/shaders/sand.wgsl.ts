/** @central One step of the pressed bed. Red is the height of the ground against its rest: prints, furrows and cracks press it, and it slumps and blows. Green is how wide a crack gapes there, which the land is darkened by; it fades with the weather like everything pressed. */
import { SAND } from '../../world/sand-params.ts';
import { SAND_WGSL } from '../../world/sand.wgsl.ts';
import { WORLD_WGSL } from '../../world/world.wgsl.ts';
import { COVER_WGSL } from './screen.wgsl.ts';

export const SAND_BED_FORMAT: GPUTextureFormat = 'rg16float';

export const SAND_STEP_WGSL = `
${COVER_WGSL}
${WORLD_WGSL}
${SAND_WGSL}

struct Stamp {
  place: vec4f,
  heading: vec4f,
  furrowStart: vec4f,
  furrowEnd: vec4f,
}

struct Sand {
  centres: vec4f,
  state: vec4f,
  ground: vec4f,
  weather: vec4f,
  stamps: array<Stamp, ${SAND.stampsPerFrame}>,
}

@group(0) @binding(0) var<uniform> sand: Sand;
@group(0) @binding(1) var bed: texture_2d<f32>;

const REPOSE_SLOPE = ${SAND.reposeSlope.toFixed(3)};
const SLUMP_RATE = ${SAND.slumpRate.toFixed(3)};
const DEEPEST = ${SAND.deepest.toFixed(3)};
const HIGHEST = ${SAND.highest.toFixed(3)};
const WIND_ACROSS = ${SAND.windAcross.toFixed(3)};
const STAMP_REACH_SQUARED = ${(SAND.stampReach ** 2).toFixed(4)};

fn wrapped(cell: vec2i) -> vec2i {
  return ((cell % SAND_SIZE) + SAND_SIZE) % SAND_SIZE;
}

fn inWindow(cell: vec2i, centre: vec2i) -> bool {
  let offset = cell - centre;
  return all(offset >= vec2i(-SAND_HALF)) && all(offset < vec2i(SAND_HALF));
}

fn cellBefore(cell: vec2i) -> vec3i {
  let face = i32(sand.state.x);
  let faceBefore = i32(sand.ground.y);
  if (faceBefore == face) {
    return vec3i(cell, 1);
  }
  if (faceBefore < 0) {
    return vec3i(0);
  }
  let before = sandCellOn(faceBefore, sandDirection(face, vec2f(cell) + 0.5));
  return vec3i(vec2i(floor(before.xy)), select(0, 1, before.z >= 0.0));
}

fn settledBed(cell: vec2i) -> vec2f {
  let before = cellBefore(cell);
  if (before.z == 0 || !inWindow(cell, vec2i(sand.centres.xy)) || !inWindow(before.xy, vec2i(sand.centres.zw))) {
    return vec2f(0.0);
  }
  return textureLoad(bed, wrapped(before.xy), 0).rg;
}

fn settledHeight(cell: vec2i) -> f32 {
  return settledBed(cell).r;
}

fn placeOf(cell: vec2i) -> vec3f {
  return sandDirection(i32(sand.state.x), vec2f(cell) + 0.5) * sand.state.z;
}

fn slumped(cell: vec2i, height: f32, here: vec3f) -> f32 {
  var moved = 0.0;
  let reposeDrop = REPOSE_SLOPE * distance(placeOf(cell + vec2i(1, 1)), here) * 0.7071;
  for (var side = 0; side < 4; side++) {
    let step = vec2i((1 - (side & 2)) * (1 - (side & 1)), (1 - (side & 2)) * (side & 1));
    let beside = cell + step;
    if (inWindow(beside, vec2i(sand.centres.xy))) {
      let difference = settledHeight(beside) - height;
      moved += sign(difference) * max(abs(difference) - reposeDrop, 0.0);
    }
  }
  return height + SLUMP_RATE * sand.ground.x * moved;
}

fn blownChange(cell: vec2i, height: f32) -> f32 {
  var change = 0.0;
  for (var side = 0; side < 4; side++) {
    let step = vec2i((1 - (side & 2)) * (1 - (side & 1)), (1 - (side & 2)) * (side & 1));
    let beside = cell + step;
    if (inWindow(beside, vec2i(sand.centres.xy))) {
      let neighbour = settledHeight(beside);
      let facing = dot(sand.weather.xy, vec2f(step));
      change += sand.weather.z * (WIND_ACROSS + facing * facing) * (neighbour - height);
      let carried = sand.weather.w * facing;
      change -= select(carried * neighbour, carried * height, carried > 0.0);
    }
  }
  return change;
}

fn rimmed(change: f32, rim: f32) -> f32 {
  return min(change, 0.0) + max(change, 0.0) * rim;
}

fn pressed(stamp: Stamp, here: vec3f, up: vec3f) -> vec2f {
  let radius = sand.state.z;
  let away = here - normalize(stamp.place.xyz) * radius;
  var change = 0.0;
  var gape = 0.0;
  let furrowed = stamp.heading.w > 0.5;
  if (!furrowed && dot(away, away) < STAMP_REACH_SQUARED) {
    let forward = stamp.heading.xyz;
    let right = normalize(cross(forward, up));
    change += rimmed(footprintDeformation(dot(away, forward), dot(away, right), stamp.place.w).offset, stamp.furrowStart.w);
  }
  if (furrowed) {
    let start = normalize(stamp.furrowStart.xyz) * radius;
    let span = normalize(stamp.furrowEnd.xyz) * radius - start;
    let along = dot(here - start, span) / max(dot(span, span), 1e-6);
    if (along >= 0.0 && along < 1.0) {
      let off = here - (start + span * along);
      let across = length(off - up * dot(off, up));
      gape = mix(stamp.heading.y, stamp.heading.z, along) * exp(-2.0 * (across * across) / (stamp.furrowStart.w * stamp.furrowStart.w));
      change += rimmed(trailOffset(across, stamp.furrowStart.w, mix(stamp.heading.x, stamp.furrowEnd.w, along)), stamp.place.w);
    }
  }
  return vec2f(change, gape);
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let centre = vec2i(sand.centres.xy);
  let cell = centre + wrapped(vec2i(clip.xy) - centre + vec2i(SAND_HALF)) - vec2i(SAND_HALF);
  let here = placeOf(cell);
  let settledHere = settledBed(cell);
  let settled = settledHere.r;
  var gape = settledHere.g * sand.state.w;
  var height = (slumped(cell, settled, here) + blownChange(cell, settled)) * sand.state.w;
  let count = i32(sand.state.y);
  for (var i = 0; i < min(count, ${SAND.stampsPerFrame}); i++) {
    let stamped = pressed(sand.stamps[i], here, normalize(here));
    height += stamped.x;
    gape = max(gape, stamped.y);
  }
  return vec4f(clamp(height, -DEEPEST, HIGHEST), gape, 0.0, 1.0);
}
`;
