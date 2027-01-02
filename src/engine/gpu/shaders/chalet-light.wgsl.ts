/** @central How light travels through a chalet. The room is filled with points, and from each of them rays go out: a ray that leaves the house brings the sky or the sunlit ground, a ray that meets a wall brings what light falls there, so after a few rounds the light has bounced from wall to wall. Four lights are kept apart, because each changes on its own: the sky, the ground outside, the lamps and the fire. A point keeps for each how much arrives and from where (`arriving`), so one baked house is right at any hour. ROOM_LIGHT holds the measures. */
import { CHALET_LIGHT, CHALET_WALKS } from '../../world/chalet/index.ts';
import { f } from './wgsl-values.ts';

export const ROOM_LIGHT = {
  wraps: 0.4, rays: 56, rounds: 4, walls: 0.5, soil: 0.3, workgroup: 4, softens: 0.05, clear: 0.05 } as const;
export const LIGHT_KINDS = ['sky', 'ground', 'lamps', 'fire'] as const;

const L = ROOM_LIGHT;

export const CHALET_ROOM_WGSL = `
struct ChaletRoom {
  low: vec4f,
  size: vec4f,
  foot: vec4f,
  ahead: vec4f,
  up: vec4f,
  aside: vec4f,
  inner: vec4f,
  roof: vec4f,
  counts: vec4u,
  walks: array<vec4f, ${2 * CHALET_WALKS.most}>,
}

fn arriving(light: vec4f, n: vec3f) -> f32 {
  let facing = light.w + 2.0 * dot(light.xyz, n);
  return max(facing, ${f(ROOM_LIGHT.wraps)} * light.w);
}
`;

export const CHALET_ROOM = { counts: 32, walks: 36, floats: 36 + 8 * CHALET_WALKS.most } as const;

const each = (line: (kind: string, index: number) => string): string => LIGHT_KINDS.map(line).join('\n');

export const CHALET_LIGHT_WGSL = `
${CHALET_ROOM_WGSL}
struct Turn { from_: u32, round: u32 }
struct Slab { at: vec4f, ahead: vec4f, up: vec4f }
struct Burner { at: vec4f, kind: vec4f }
struct Met { away: f32, normal: vec3f }
@group(0) @binding(0) var<uniform> room: ChaletRoom;
@group(0) @binding(1) var<storage, read> slabs: array<Slab, ${CHALET_LIGHT.most}>;
@group(0) @binding(2) var<storage, read> burners: array<Burner>;
@group(0) @binding(3) var smooth_: sampler;
@group(0) @binding(12) var<uniform> turnOf: Turn;
${each((kind, index) => `@group(0) @binding(${4 + index}) var ${kind}Before: texture_3d<f32>;`)}
${each((kind, index) => `@group(0) @binding(${8 + index}) var ${kind}Made: texture_storage_3d<rgba16float, write>;`)}

fn inSlab(slab: Slab, v: vec3f) -> vec3f {
  return vec3f(dot(v, slab.ahead.xyz), dot(v, slab.up.xyz), dot(v, cross(slab.ahead.xyz, slab.up.xyz)));
}

fn halfOf(slab: Slab) -> vec3f {
  return vec3f(slab.at.w, slab.ahead.w, slab.up.w);
}

fn metBy(from_: vec3f, way: vec3f, farthest: f32) -> Met {
  var met = Met(farthest, vec3f(0.0));
  for (var index = 0u; index < min(room.counts.x, ${CHALET_LIGHT.most}u); index++) {
    let slab = slabs[index];
    let start = inSlab(slab, from_ - slab.at.xyz);
    let along = inSlab(slab, way);
    let steep = 1.0 / select(along, vec3f(1e-6), abs(along) < vec3f(1e-6));
    let middle = -start * steep;
    let reach = abs(steep) * halfOf(slab);
    let enters = middle - reach;
    let leaves = middle + reach;
    let first = max(max(enters.x, enters.y), enters.z);
    let last = min(min(leaves.x, leaves.y), leaves.z);
    if (first < last && first > 0.0 && first < met.away) {
      let face = -sign(along) * step(vec3f(first), enters);
      met = Met(first, face.x * slab.ahead.xyz + face.y * slab.up.xyz + face.z * cross(slab.ahead.xyz, slab.up.xyz));
    }
  }
  return met;
}

fn isBuried(spot: vec3f) -> bool {
  for (var index = 0u; index < min(room.counts.x, ${CHALET_LIGHT.most}u); index++) {
    let slab = slabs[index];
    if (all(abs(inSlab(slab, spot - slab.at.xyz)) < halfOf(slab) + ${f(L.clear - 1e-3)})) {
      return true;
    }
  }
  return false;
}

fn freed(spot: vec3f) -> vec3f {
  if (!isBuried(spot)) {
    return spot;
  }
  var at = spot;
  var least = 1e4;
  for (var index = 0u; index < min(room.counts.x, ${CHALET_LIGHT.most}u); index++) {
    let slab = slabs[index];
    let local = inSlab(slab, spot - slab.at.xyz);
    let reach = halfOf(slab) + ${f(L.clear)};
    if (any(abs(local) >= reach)) {
      continue;
    }
    let axes = array<vec3f, 3>(slab.ahead.xyz, slab.up.xyz, cross(slab.ahead.xyz, slab.up.xyz));
    for (var way = 0u; way < 6u; way++) {
      let axis = way / 2u;
      let out = select(-reach[axis], reach[axis], way % 2u == 0u) - local[axis];
      let there = spot + axes[axis] * out;
      if (abs(out) < least && !isBuried(there)) {
        least = abs(out);
        at = there;
      }
    }
  }
  return at;
}

fn rayOf(index: u32, turn: f32) -> vec3f {
  let y = 1.0 - (2.0 * f32(index) + 1.0) / ${f(L.rays)};
  let wide = sqrt(max(1.0 - y * y, 0.0));
  let angle = f32(index) * 2.3999632 + turn;
  return vec3f(wide * cos(angle), y, wide * sin(angle));
}

@compute @workgroup_size(${L.workgroup}, ${L.workgroup}, ${L.workgroup})
fn main(@builtin(global_invocation_id) asked: vec3u) {
  let id = asked + vec3u(0u, 0u, turnOf.from_);
  let cells = textureDimensions(skyMade);
  if (any(id >= cells)) {
    return;
  }
  let spot = freed(room.low.xyz + (vec3f(id) + 0.5) / vec3f(cells) * room.size.xyz);
  ${each((kind) => `var ${kind} = vec4f(0.0);`)}
  let turn = fract(sin(dot(vec3f(id), vec3f(12.9898, 78.233, 37.719))) * 43758.5453) * 6.2831853;
  let soil = room.inner.w;
  for (var index = 0u; index < ${L.rays}u; index++) {
    let way = rayOf(index, turn);
    let toSoil = select(1e4, (soil - spot.y) / min(way.y, -1e-4), way.y < 0.0 && spot.y > soil);
    let met = metBy(spot, way, toSoil);
    let share = vec4f(way, 1.0) / ${f(L.rays)};
    if (met.away >= toSoil) {
      let isOpen = way.y > 0.0;
      sky += share * select(0.0, 1.0, isOpen);
      ground += share * select(1.0, 0.0, isOpen);
      continue;
    }
    if (turnOf.round == 0u) {
      continue;
    }
    let there = (spot + way * met.away + met.normal * room.low.w * 0.6 - room.low.xyz) / room.size.xyz;
    ${each((kind) => `${kind} += share * ${f(L.walls)} * arriving(textureSampleLevel(${kind}Before, smooth_, there, 0.0), met.normal);`)}
  }
  for (var index = 0u; index < min(room.counts.y, ${CHALET_LIGHT.burning}u); index++) {
    let lamp = burners[index];
    let toLamp = lamp.at.xyz - spot;
    let away = length(toLamp);
    let way = toLamp / max(away, 1e-3);
    if (metBy(spot, way, away).away < away) {
      continue;
    }
    let light = vec4f(way, 1.0) * lamp.at.w / (4.0 * (away * away + ${f(L.softens)}));
    lamps += light * (1.0 - lamp.kind.x);
    fire += light * lamp.kind.x;
  }
  ${each((kind) => `textureStore(${kind}Made, id, ${kind});`)}
}
`;
