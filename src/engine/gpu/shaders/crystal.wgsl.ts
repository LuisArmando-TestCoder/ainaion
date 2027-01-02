/** @central Draws every crystal of every world. The laws of light are in techniques/crystal-optics.wgsl.ts; here a crystal is stood on its foot, cut to its habit, and given something to bend. A ray that leaves it looks first into the picture already drawn behind it, and trusts it only where the point found there really lies on the ray; else it asks the place. A place is told in four functions: `crystalWorld` and `crystalTurned` lead from its own metres to the world, `crystalSurroundings` says what light comes from a direction, and `crystalLit` how much falls on a face. Edges are a little rounded, its skin is CRYSTAL_GRAMMAR, steps across the long sides and pits that water has eaten, and thin cracks inside throw rainbows. `white` is how much white there is in the light that thin skins part, for blue light alone has no rainbow in it. `fire` widens the true spread of colours so that it can be seen on crystals this thin. The levels of world/crystal/crystal-levels.ts are one program with fewer rays. */
import { CRYSTAL_OPTICS, CRYSTAL_OPTICS_WGSL } from '../../techniques/index.ts';
import { FACES_PER_HABIT } from '../../world/crystal/crystal-habit.ts';
import { CRYSTAL_LEVELS } from '../../world/crystal/crystal-levels.ts';
import { INTERLEAVED_WGSL, UNPROJECT_WGSL } from './screen.wgsl.ts';
import { CRYSTAL_GRAMMAR, GROWN_WGSL, heapedKitWgsl, layeredWgsl } from '../../mappings/textures/index.ts';
import { f } from './wgsl-values.ts';

export const CRYSTAL_LOOK = {
  behind: { guess: 4, looks: 3, trusts: [0.9, 0.985], edge: 0.04 },
  milk: { rises: 0.3, cloud: 2.6, veil: 0.12, gain: 0.55 },
  film: { bands: 0.55, grain: 0.35 },
  cracks: { each: 2, tilt: 1.5, heights: [0.2, 0.85], thick: [120, 820], patch: [0.42, 0.62], fine: [0.23, 0.13], gain: 5, closes: 0.25 },
  skin: { edge: 0.05, upright: 0.1, dulls: 0.6 },
  fire: 3,
  white: 0.75,
  plainPath: 1.3,
  root: 0.35,
} as const;

const L = CRYSTAL_LOOK;

export interface CrystalPlace {
  readonly common: string;
  readonly eye: string;
}

export const crystalWgsl = ({ common, eye }: CrystalPlace): string => `
${common}
${INTERLEAVED_WGSL}
${UNPROJECT_WGSL}
${heapedKitWgsl({ grit: 'grit', sampler: 'grainSampler' })}${GROWN_WGSL}${layeredWgsl('crystalGrown', CRYSTAL_GRAMMAR)}
override CRYSTAL_RAYS: i32 = ${CRYSTAL_LEVELS.spectral.rays};
override CRYSTAL_HITS: i32 = ${CRYSTAL_LEVELS.spectral.hits};
override CRYSTAL_FROM: f32 = ${f(CRYSTAL_LEVELS.spectral.from)};
override CRYSTAL_CORNERS: u32 = 3u;
const CRYSTAL_FACES = ${FACES_PER_HABIT}u;

struct CrystalRow {
  foot: vec4f,
  axis: vec4f,
  cluster: vec4f,
  kind: vec4f,
  light: vec4f,
}

struct CrystalMatter {
  bends: vec4f,
  takes: vec4f,
  film: vec4f,
}

@group(1) @binding(0) var<storage, read> crystalRows: array<CrystalRow>;
@group(1) @binding(1) var<storage, read> crystalCorners: array<vec4f>;
@group(1) @binding(2) var<storage, read> crystalPlanes: array<vec4f>;
@group(1) @binding(3) var<storage, read> crystalMatters: array<CrystalMatter>;
@group(2) @binding(0) var behindPicture: texture_2d<f32>;
@group(2) @binding(1) var behindDepth: texture_depth_2d;

struct CrystalOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) within: vec3f,
  @location(3) @interpolate(flat) normal: vec3f,
  @location(4) @interpolate(flat) right: vec3f,
  @location(5) @interpolate(flat) axis: vec4f,
  @location(6) @interpolate(flat) body: vec4f,
  @location(7) @interpolate(flat) room: vec4f,
}

fn crystalPlane(body: ClearBody, face: u32) -> vec4f {
  let plane = crystalPlanes[body.first + face];
  return vec4f(plane.xyz, plane.w + select(0.0, plane.y * body.long, face >= ${FACES_PER_HABIT >> 1}u && face < CRYSTAL_FACES - 1u));
}

${CRYSTAL_OPTICS_WGSL}

fn crystalLarge(cluster: vec4f) -> f32 {
  let lens = length(vec3f(frame.viewProjection[0].y, frame.viewProjection[1].y, frame.viewProjection[2].y));
  return cluster.w * lens / max(distance(cluster.xyz, ${eye}), cluster.w);
}

@vertex
fn crystalVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> CrystalOut {
  let row = crystalRows[index];
  let habit = u32(row.kind.x);
  let cut = crystalCorners[habit * CRYSTAL_CORNERS + corner];
  let code = u32(cut.w + 0.5);
  let girth = row.foot.w;
  let long = row.axis.w / girth;
  let within = cut.xyz + vec3f(0.0, select(0.0, long, code >= CRYSTAL_FACES), 0.0);
  let axis = row.axis.xyz;
  let aside = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(axis.y) > 0.9);
  let level = normalize(cross(axis, aside));
  let right = level * cos(row.kind.z) + cross(axis, level) * sin(row.kind.z);
  let forth = cross(right, axis);
  let plane = crystalPlanes[habit * CRYSTAL_FACES + code % CRYSTAL_FACES].xyz;
  let local = row.foot.xyz + (right * within.x + axis * within.y + forth * within.z) * girth;
  let world = crystalWorld(local);
  let ease = clamp((crystalLarge(row.cluster) / CRYSTAL_FROM - 1.0) / ${f(CRYSTAL_LEVELS.eases - 1)}, 0.0, 1.0);
  return CrystalOut(frame.viewProjection * vec4f(world, 1.0), world, local, within, plane, right, vec4f(axis, long), vec4f(girth, f32(habit) + row.light.w * 0.99, row.kind.y, ease), vec4f(row.light.rgb, row.kind.w));
}

struct Placed {
  right: vec3f,
  axis: vec3f,
  forth: vec3f,
}

fn fromCrystal(placed: Placed, v: vec3f) -> vec3f {
  return placed.right * v.x + placed.axis * v.y + placed.forth * v.z;
}

fn behindSeen(world: vec3f, way: vec3f, otherwise: vec3f) -> vec3f {
  let size = vec2f(textureDimensions(behindPicture));
  var metres = ${f(L.behind.guess)};
  var found = vec4f(otherwise, 0.0);
  for (var look = 0; look < ${L.behind.looks}; look++) {
    let clip = frame.viewProjection * vec4f(world + way * metres, 1.0);
    let ndc = clip.xy / max(clip.w, 1e-4);
    let inside = 1.0 - max(abs(ndc.x), abs(ndc.y));
    if (clip.w <= 0.0 || inside <= 0.0) {
      return mix(otherwise, found.rgb, found.a);
    }
    let pixel = vec2u((ndc * vec2f(0.5, -0.5) + 0.5) * size);
    let toward = unproject(ndc, max(textureLoad(behindDepth, pixel, 0), 1e-6)) - world;
    let onRay = dot(toward, way) / max(length(toward), 1e-4);
    let trust = smoothstep(${L.behind.trusts.map(f).join(', ')}, onRay) * smoothstep(0.0, ${f(L.behind.edge)}, inside);
    if (trust >= found.a) {
      found = vec4f(textureLoad(behindPicture, pixel, 0).rgb, trust);
    }
    metres = clamp(dot(toward, way), 0.05, 400.0);
  }
  return mix(otherwise, max(found.rgb, vec3f(0.0)), found.a);
}

fn whitened(light: vec3f) -> vec3f {
  return mix(light, vec3f(max(light.r, max(light.g, light.b))), ${f(L.white)});
}

struct CrystalSkin {
  n: vec3f,
  dull: f32,
}

fn skinOf(in: CrystalOut, body: ClearBody, lying: Spot, milky: f32) -> CrystalSkin {
  let side = step(abs(in.normal.y), ${f(L.skin.upright)});
  let grown = crystalGrown(lying, Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), side, milky);
  let soft = edgeSoftened(body, in.within, in.normal, ${f(L.skin.edge)});
  return CrystalSkin(normalize(soft - leanedBy(grown.climbs, in.normal, lying.across, lying.down)), clamp(1.0 - ${f(L.skin.dulls)} * (1.0 - grown.tone.g), 0.0, 1.0));
}

fn withCracks(in: CrystalOut, placed: Placed, body: ClearBody, way: vec3f, unbroken: vec3f) -> vec3f {
  let ends = wallAhead(body, in.within, way).metres;
  var light = unbroken;
  for (var crack = 0; crack < ${L.cracks.each}; crack++) {
    let own = fract(in.body.y * (7.31 + 3.17 * f32(crack)));
    let normal = normalize(vec3f(cos(own * 40.0) * ${f(L.cracks.tilt)}, 1.0, sin(own * 40.0) * ${f(L.cracks.tilt)}));
    let rises = body.long * mix(${L.cracks.heights.map(f).join(', ')}, own);
    let closing = dot(way, normal);
    let metres = (rises * normal.y - dot(in.within, normal)) / select(closing, 1e-4, abs(closing) < 1e-4);
    if (metres > 0.0 && metres < ends) {
      let met = in.within + way * metres;
      let flaw = smoothstep(${L.cracks.patch.map(f).join(', ')}, grainAt(met * ${f(L.cracks.fine[0])} + own));
      let thick = mix(${L.cracks.thick.map(f).join(', ')}, grainAt(met * ${f(L.cracks.fine[1])} + own * 3.0));
      let back = reflect(way, normal);
      let shine = whitened(crystalSurroundings(in.local, fromCrystal(placed, back), in.room)) * ${f(L.cracks.gain)};
      let open = smoothstep(0.0, ${f(L.cracks.closes)}, 1.0 - body.index * body.index * (1.0 - closing * closing));
      let share = skinShare(abs(closing), body.index, 1.0, thick, body.index) * flaw * open;
      light = light * (1.0 - share) + shine * share;
    }
  }
  return light;
}

fn crystalFragmentLight(in: CrystalOut, lying: Spot) -> vec3f {
  let placed = Placed(in.right, in.axis.xyz, cross(in.right, in.axis.xyz));
  let matter = crystalMatters[u32(in.body.z)];
  let girth = in.body.x;
  let away = in.local - ${eye};
  let sight = normalize(vec3f(dot(away, placed.right), dot(away, placed.axis), dot(away, placed.forth)));
  let middleIndex = matter.bends.x + matter.bends.y / (WAVES.y * WAVES.y);
  let body = ClearBody(u32(in.body.y) * CRYSTAL_FACES, in.axis.w, middleIndex);
  let isTraced = CRYSTAL_RAYS > 0 && in.body.w > 0.0;
  var n = in.normal;
  var dull = 1.0;
  if (isTraced) {
    let skin = skinOf(in, body, lying, clamp(matter.bends.w, 0.0, 1.0));
    n = normalize(mix(n, skin.n, in.body.w));
    dull = mix(1.0, skin.dull, in.body.w);
  }
  let facing = clamp(-dot(n, sight), 0.001, 1.0);
  let grown = grainAt(in.within * vec3f(0.21, 0.05, 0.21) + in.body.y * 0.37);
  let bands = in.within.y / in.axis.w * ${f(L.film.bands)} + (grown - 0.5) * ${f(L.film.grain * 2)} + 0.5 - ${f(L.film.bands / 2)};
  let mirrored = select(vec3f(thrownBack(facing, 1.0, middleIndex)), skinShare(facing, 1.0, matter.bends.z, mix(matter.film.x, matter.film.y, clamp(bands, 0.0, 1.0)), middleIndex), matter.bends.z > 1.0);
  let around = crystalSurroundings(in.local, fromCrystal(placed, reflect(sight, n)), in.room);
  let mirror = select(around, whitened(around), matter.bends.z > 1.0);
  let root = crystalLit(in.local, placed.axis, in.room) * ${f(L.root)};

  let straight = refract(sight, n, 1.0 / middleIndex);
  var inside = crystalSurroundings(in.local, fromCrystal(placed, straight), in.room) * exp(-matter.takes.rgb * girth * ${f(L.plainPath)});
  if (isTraced) {
    let strays = (interleaved(in.clip.xy, frame.screen.z % 64.0) - 0.5) * ${f(CRYSTAL_OPTICS.bandWide)};
    var traced = vec3f(0.0);
    for (var ray = 0; ray < 3; ray++) {
      if (ray >= CRYSTAL_RAYS) {
        break;
      }
      let wave = select(WAVES[ray], WAVES.y, CRYSTAL_RAYS == 1) + strays;
      let index = indexFor(matter.bends.x, matter.bends.y, wave, ${f(L.fire)});
      let passed = throughCrystal(ClearBody(body.first, body.long, index), in.within, refract(sight, n, 1.0 / index), CRYSTAL_HITS);
      let leaves = in.local + fromCrystal(placed, passed.at - in.within) * girth;
      let way = fromCrystal(placed, passed.way);
      var seen = root * (0.4 + 1.2 * grainAt(passed.at * 0.4 + in.body.y));
      if (!passed.isRooted) {
        seen = behindSeen(in.world + crystalTurned(leaves - in.local), crystalTurned(way), crystalSurroundings(leaves, way, in.room));
      }
      let light = seen * passed.kept * exp(-matter.takes.rgb * passed.metres * girth);
      if (CRYSTAL_RAYS == 1) {
        traced = light;
      } else {
        traced[ray] = light[ray];
      }
    }
    inside = mix(inside, withCracks(in, placed, body, straight, traced), in.body.w);
  }

  let depth = in.within.y / in.axis.w;
  let cloud = grainAt((in.within + straight * 0.6) * vec3f(0.16, 0.07, 0.16) + in.body.y * 0.61);
  let milk = clamp(matter.bends.w * (exp(-depth / ${f(L.milk.rises)}) + ${f(L.milk.veil)}) * smoothstep(0.35, 0.8, cloud) * ${f(L.milk.cloud)}, 0.0, 0.9);
  let clouded = crystalLit(in.local, fromCrystal(placed, n), in.room) * exp(-matter.takes.rgb * girth) * ${f(L.milk.gain)};
  return mirror * mirrored * dull + mix(inside, clouded, milk) * (1.0 - mirrored);
}

@fragment
fn crystalFragment(in: CrystalOut) -> @location(0) vec4f {
  let lying = Spot(in.within * in.body.x, dpdx(in.within) * in.body.x, dpdy(in.within) * in.body.x);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(crystalFragmentLight(in, lying), 1.0);
}
`;
