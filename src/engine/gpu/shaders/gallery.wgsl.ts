/** @central The white rooms. Lines of light run along the ceiling from the middle of every cell to each side that is open, so they draw the way through the maze. Walls and ceiling are matt white; the polished floor sends a true mirror ray through the plan of the maze, which finds walls, works and lights on its own, so nothing is drawn twice. Far down a long vista everything dissolves into the light of the rooms, so no end shows. The being shows in the floor by its own capsules. */
import { WORK_FRAME, GALLERY_MATTERS, type GalleryMatter } from '../../mesh/cave/gallery-mesh.ts';
import { FAR_HALL, GALLERY, GALLERY_LEFT, GALLERY_ROWS } from '../../world/cave/gallery-plan.ts';
import { MOST_WORKS } from '../gallery-works.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { BODY_SHADOW_WGSL, CASTER_STRUCT_WGSL } from './casters.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const GALLERY_LOOK = {
  white: [0.83, 0.835, 0.84],
  floor: [0.66, 0.67, 0.685],
  frame: [0.035, 0.035, 0.038],
  strip: 7,
  stripWide: 0.045,
  stripFrom: 0.5,
  bounce: 0.82,
  power: 1.95,
  corner: 0.3,
  cornerMetres: 0.42,
  polish: 0.13,
  wallSheen: 0.025,
  mirrorCells: 14,
  gloss: 0.006,
  workLight: 1.12,
  wornFrom: 8.8,
  wornTo: 1.2,
  wornMetres: 3.1,
  clearMetres: 14,
  dissolveMetres: 52,
  distance: 1.5,
} as const;

const L = GALLERY_LOOK;
const matter = (name: GalleryMatter): string => `${GALLERY_MATTERS.indexOf(name)}u`;
const { side, cell, height, wall } = GALLERY;

export const GALLERY_WGSL = `
${CAVE_COMMON_WGSL}
${CASTER_STRUCT_WGSL}
${INTERLEAVED_WGSL}
@group(1) @binding(0) var<uniform> casters: Casters;
@group(1) @binding(1) var<storage, read> cells: array<vec2u>;
struct HungWork {
  shape: vec4f,
  ground: vec4f,
}
@group(1) @binding(2) var<uniform> works: array<HungWork, ${MOST_WORKS}>;
@group(1) @binding(3) var pictures: texture_2d_array<f32>;
@group(1) @binding(4) var pictureSampler: sampler;
@group(0) @binding(3) var grain: texture_3d<f32>;
@group(0) @binding(4) var grainSampler: sampler;
${BODY_SHADOW_WGSL}

const CELL = ${f(cell)};
const STRIPS_LOWER = ${f(height)};
const HALF_WALL = ${f(wall / 2)};

struct GalleryIn {
  @location(0) at: vec3f,
  @location(1) normal: vec4f,
  @location(2) uv: vec2f,
  @location(3) what: u32,
}

struct GalleryOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) @interpolate(flat) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) @interpolate(flat) what: u32,
  @location(4) world: vec3f,
}

@vertex
fn galleryVertex(in: GalleryIn) -> GalleryOut {
  let world = caveWorld(in.at);
  return GalleryOut(frame.viewProjection * vec4f(world, 1.0), in.at - cave.gallery.xyz, in.normal.xyz, in.uv, in.what, world);
}

fn highOver(row: i32) -> f32 {
  return select(${f(height)}, ${f(FAR_HALL.height)}, row >= ${side});
}

fn cellAt(p: vec2f) -> vec2i {
  return vec2i(floor(vec2f((p.x - ${f(GALLERY_LEFT)}) / CELL, p.y / CELL)));
}

fn cellOf(index: vec2i) -> vec2u {
  if (index.y < 0) {
    return vec2u(select(15u, 3u, index.x == ${Math.floor(side / 2)}), 0u);
  }
  if (any(index < vec2i(0)) || any(index >= vec2i(${side}, ${GALLERY_ROWS}))) {
    return vec2u(15u, 0u);
  }
  return cells[u32(index.y * ${side} + index.x)];
}

fn centreOf(index: vec2i) -> vec2f {
  return vec2f(${f(GALLERY_LEFT)}, 0.0) + (vec2f(index) + 0.5) * CELL;
}

const SIDES = array<vec2i, 4>(vec2i(-1, 0), vec2i(1, 0), vec2i(0, -1), vec2i(0, 1));

fn hallShare(z: f32) -> f32 {
  return whiteReach(z);
}

fn stripsOver(p: vec3f, n: vec3f, index: vec2i, shut: u32) -> f32 {
  let middle = centreOf(index);
  let high = highOver(index.y);
  let taller = high / STRIPS_LOWER;
  var gathered = 0.0;
  for (var way = 0u; way < 4u; way++) {
    if ((shut & (1u << way)) != 0u) {
      continue;
    }
    let toward = vec2f(SIDES[way]);
    for (var part = 0; part < 2; part++) {
      let spot = middle + toward * CELL * (0.125 + 0.25 * f32(part));
      let away = vec3f(spot.x, high - 0.02, spot.y) - p;
      let squared = dot(away, away);
      let l = away / sqrt(squared);
      gathered += max(dot(n, l), 0.0) * (0.15 + 0.85 * max(l.y, 0.0)) / (squared + 0.55);
    }
  }
  return gathered * taller * taller;
}

fn cornerShade(p: vec3f, n: vec3f, index: vec2i, shut: u32) -> f32 {
  let start = p.xz - centreOf(index);
  let reach = CELL * 0.5 - HALF_WALL;
  let gaps = vec4f(start.x + reach, reach - start.x, start.y + reach, reach - start.y);
  var shade = 1.0;
  for (var way = 0u; way < 4u; way++) {
    let toward = vec2f(SIDES[way]);
    if ((shut & (1u << way)) != 0u && abs(dot(n.xz, toward)) < 0.5) {
      shade *= 1.0 - ${f(L.corner)} * exp(-max(gaps[way], 0.0) / ${f(L.cornerMetres)});
    }
  }
  shade *= mix(1.0 - ${f(L.corner)} * exp(-max(p.y, 0.0) / ${f(L.cornerMetres)}), 1.0, step(0.5, abs(n.y)));
  return shade * mix(1.0 - ${f(L.corner * 0.6)} * exp(-max(highOver(index.y) - p.y, 0.0) / ${f(L.cornerMetres)}), 1.0, step(0.5, abs(n.y)));
}

fn roomLight(p: vec3f, n: vec3f, isWhole: bool) -> f32 {
  let index = cellAt(p.xz + n.xz * 0.02);
  let own = cellOf(index).x;
  var gathered = stripsOver(p, n, index, own);
  if (isWhole) {
    for (var way = 0u; way < 4u; way++) {
      if ((own & (1u << way)) == 0u) {
        let next = index + SIDES[way];
        gathered += stripsOver(p, n, next, cellOf(next).x) * 0.8;
      }
    }
  } else {
    gathered *= 1.35;
  }
  return (${f(L.bounce)} + ${f(L.power)} * gathered) * cornerShade(p, n, index, own) * hallShare(p.z);
}

fn ceilingAt(p: vec2f, pixel: f32) -> vec3f {
  let index = cellAt(p);
  let shut = cellOf(index).x;
  let start = p - centreOf(index);
  var gap = 10.0;
  for (var way = 0u; way < 4u; way++) {
    if ((shut & (1u << way)) == 0u) {
      let toward = vec2f(SIDES[way]);
      let along = clamp(dot(start, toward), 0.0, CELL * 0.5);
      gap = min(gap, max(abs(start.x - toward.x * along), abs(start.y - toward.y * along)));
    }
  }
  let edge = max(pixel, 0.004);
  let wide = ${f(L.stripWide)};
  let line = 1.0 - smoothstep(wide - edge * 0.5, wide + edge, gap);
  let glow = exp(-gap * 3.2) * 0.35 + 0.12 * exp(-gap * 0.9);
  let lit = (${f(L.bounce)} * 0.92 + glow) * hallShare(p.y);
  return mix(${vec3(L.white)} * lit, vec3f(1.0, 0.985, 0.96) * ${f(L.strip)} * hallShare(p.y), line * min(1.0, wide * 2.0 / edge));
}

fn pictureAt(piece: u32, uv: vec2f, level: f32) -> vec3f {
  let work = works[piece];
  let picture = textureSampleLevel(pictures, pictureSampler, uv, i32(max(work.shape.z, 0.0)), level).rgb;
  return select(picture, work.ground.rgb, work.shape.z < 0.0);
}

fn wallAt(p: vec3f, n: vec3f, index: vec2i, way: u32) -> vec3f {
  let light = roomLight(p, n, false);
  let held = (cellOf(index).y >> (way * 8u)) & 255u;
  if (held > 0u) {
    let shape = works[held - 1u].shape;
    let size = shape.xy;
    let start = vec2f(dot(p.xz - centreOf(index), vec2f(n.z, -n.x)), p.y - shape.w);
    let gap = max(abs(start.x) - size.x * 0.5, abs(start.y) - size.y * 0.5);
    if (gap < 0.0) {
      return pictureAt(held - 1u, vec2f(start.x / size.x + 0.5, 0.5 - start.y / size.y), 2.0) * light * ${f(L.workLight)};
    }
    if (gap < ${f(WORK_FRAME.edge)}) {
      return ${vec3(L.frame)} * light;
    }
  }
  return ${vec3(L.white)} * light;
}

fn mirrorRay(start: vec3f, way: vec3f) -> vec3f {
  var index = cellAt(start.xz);
  var entered = 0.0;
  let inverse = 1.0 / select(way.xz, vec2f(1e-5), abs(way.xz) < vec2f(1e-5));
  for (var step = 0; step < ${L.mirrorCells}; step++) {
    let own = cellOf(index).x;
    let middle = centreOf(index);
    let ahead = sign(way.xz);
    let open = (middle + ahead * CELL * 0.5 - start.xz) * inverse;
    let isAcross = open.x < open.y;
    let way4 = select(select(2u, 3u, ahead.y > 0.0), select(0u, 1u, ahead.x > 0.0), isAcross);
    var leaves = min(open.x, open.y);
    let isShut = (own & (1u << way4)) != 0u;
    if (isShut) {
      leaves -= HALF_WALL * abs(select(inverse.y, inverse.x, isAcross));
    }
    let toCeiling = (select(0.0, highOver(index.y), way.y > 0.0) - start.y) / select(way.y, 1e-5, abs(way.y) < 1e-5);
    if (toCeiling > 0.0 && toCeiling < leaves) {
      if (toCeiling < entered - 0.01) {
        return ${vec3(L.white)} * roomLight(start + way * entered, vec3f(0.0, 0.0, 1.0), false);
      }
      let spot = start + way * toCeiling;
      return select(${vec3(L.floor)} * roomLight(spot, vec3f(0.0, 1.0, 0.0), false), ceilingAt(spot.xz, 0.004 + toCeiling * 0.002), way.y > 0.0);
    }
    if (isShut) {
      let toward = vec2f(SIDES[way4]);
      return wallAt(start + way * leaves, vec3f(-toward.x, 0.0, -toward.y), index, way4);
    }
    index += SIDES[way4];
    entered = leaves;
    if (index.y < -2) {
      return vec3f(0.02);
    }
  }
  return ${vec3(L.white)} * ${f(L.bounce)};
}

fn dissolved(metres: f32) -> f32 {
  let share = max(metres - ${f(L.clearMetres)}, 0.0) / ${f(L.dissolveMetres)};
  return 1.0 - exp(-share * share);
}

fn farther(color: vec3f, lost: f32) -> vec3f {
  return mix(color, ${vec3(L.white)} * ${f(L.distance)}, lost);
}

@fragment
fn galleryFragment(in: GalleryOut) -> @location(0) vec4f {
  let made = in.what & 255u;
  let pixel = length(fwidth(in.local));
  let work = works[in.what >> 8u];
  let painted = textureSampleGrad(pictures, pictureSampler, in.uv, i32(max(work.shape.z, 0.0)), dpdx(in.uv), dpdy(in.uv)).rgb;
  let picture = select(painted, work.ground.rgb, work.shape.z < 0.0);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let p = in.local;
  let away = cave.eye.xyz - cave.gallery.xyz - p;
  let whole = smoothstep(-${f(L.wornFrom)}, -${f(L.wornTo)}, p.z);
  if (whole < 1.0 && dot(textureSampleLevel(grain, grainSampler, in.local / ${f(L.wornMetres)}, 0.0), vec4f(0.0, 0.5, 0.3, 0.2)) + whole * 1.1 < 0.95) {
    discard;
    return vec4f(0.0);
  }
  let view = normalize(away);
  let lost = dissolved(length(away));
  let n = normalize(in.normal);
  if (made == ${matter('ceiling')}) {
    return vec4f(farther(ceilingAt(p.xz, pixel), lost), 1.0);
  }
  let light = roomLight(p, n, true);
  let facing = clamp(dot(n, view), 0.0, 1.0);
  let grazing = pow(max(1.0 - facing, 0.0), 5.0);
  if (made == ${matter('work')}) {
    return vec4f(farther(picture * light * ${f(L.workLight)}, lost), 1.0);
  }
  if (made == ${matter('frame')}) {
    return vec4f(farther(${vec3(L.frame)} * light + 0.25 * grazing * light, lost), 1.0);
  }
  let isFloor = made == ${matter('floor')};
  let spread = (vec2f(interleaved(in.clip.xy, frame.screen.z), interleaved(in.clip.yx + 17.0, frame.screen.z)) - 0.5) * ${f(L.gloss)};
  if (isFloor) {
    let under = bodiesShadow(in.world, cave.up.xyz);
    let soft = 0.62 + 0.38 * under;
    let bounced = normalize(vec3f(-view.x + spread.x, view.y, -view.z + spread.y));
    let seen = mirrorRay(p, bounced) * bodiesShadow(in.world, caveTurned(bounced));
    let share = ${f(L.polish)} + ${f(1 - L.polish)} * grazing;
    return vec4f(farther(mix(${vec3(L.floor)} * light * soft, seen, share), lost), 1.0);
  }
  var color = ${vec3(L.white)} * light;
  let share = ${f(L.wallSheen)} + 0.6 * grazing;
  if (share > 0.05) {
    let bounced = normalize(reflect(-view, n) + vec3f(0.0, spread));
    color = mix(color, mirrorRay(p + n * 0.01, bounced), share);
  }
  return vec4f(farther(color, lost), 1.0);
}
`;
