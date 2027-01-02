/** @central The poncho on the card, for everybody who wears one. Its middle surface is the net of points that the cloth engine moves, drawn as a smooth sheet through them (`clothAt`), and all else is laid on that one function: the two faces of a thick cloth that meet round its hem, the nap of raised wool as shells over the face, and the tassels, whose threads follow the outermost, unwoven strip of the same net. What the wool looks like comes from the shared layers (materials/blanket.ts), what it is dyed with from world/garments/poncho.ts. A stripe is never looked up at one spot: `dyedOver` gives its mean over a whole pixel, so stripes from afar run together into their own colour and do not shimmer. Between the points of the net the sheet bends by itself, so every corner asks `outOfBody` once more, with half its own thickness and with what a flat face may cut off a round limb. In a wild leap a limb may still get a little through the cloth for a moment, so the outer face counts as `covers` metres nearer to the eye than it is, and hides it (`beforeTheSkin`). Folds darken where they close, by the bend of the sheet itself. `PONCHO_BODY_WGSL` knows no world and can be drawn alone; `ponchoWgsl` adds the light of the place its wearer stands in. */
import { BLANKET_GRAMMAR, GROWN_WGSL, layeredWgsl, MATERIAL_WGSL, NAP_PELT, PELT_WGSL, peltWgsl } from '../../mappings/textures/index.ts';
import { FRINGE_WGSL } from '../../mappings/geometry/index.ts';
import { PIECES, PONCHO, PONCHO_STRIPES, type Stripe } from '../../world/garments/poncho.ts';
import { PONCHO_STRIDE, PONCHO_LIMBS, PONCHO_NET } from '../../world/garments/poncho-net.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { BODY_LIGHT_WGSL } from './body-light.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { OWN_BODY_WGSL } from './own-body.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f } from './wgsl-values.ts';

export const PONCHO_COPIES = 14;
export const PONCHO_LAYERS = { faces: 2, shells: 8 } as const;
export const WORN_FLOATS = 24;
export const PONCHO_BINDINGS = { net: 0, worn: 1, grit: 2, gritSampler: 3, tassels: 4, limbs: 5 } as const;

export const PONCHO_LOOK = {
  lies: 0.75,
  covers: 0.03,
  root: 0.3,
  tip: 1.22,
  inside: 0.62,
  ragged: { metres: 0.012, by: 0.0019 },
  yarn: { metres: 0.0068, tone: 0.2, warms: 0.05 },
  flecks: { metres: 0.0075, from: 0.1, to: 0.3, paler: 0.9 },
  folds: { closes: 0.07, least: 0.42 },
  fuzz: { edge: 3, sunned: 0.3, sky: 0.12 },
  worn: 0.15,
  aged: 0.1,
  tassel: { knot: [0.05, 0.13], swells: 0.55, tapers: 0.45, frays: [0.5, 1], twist: 0.013, strays: 0.011, shortest: 0.66, hairs: 9 },
} as const;

const L = PONCHO_LOOK;

const startsOf = (stripes: readonly Stripe[]): readonly number[] => stripes.map((_, place) => stripes.slice(0, place).reduce((sum, { wide }) => sum + wide, 0));
const table = (kind: string, name: string, values: readonly string[]): string => `const ${name} = array<${kind}, ${values.length}>(${values.join(', ')});`;
const starts = startsOf(PONCHO_STRIPES);
const ends = PONCHO_STRIPES.map(({ wide }, place) => (place === PONCHO_STRIPES.length - 1 ? PIECES.wide + 1 : starts[place]! + wide));

export const PONCHO_BODY_WGSL = `
${MATERIAL_WGSL}
${GROWN_WGSL}
${layeredWgsl('blanketGrown', BLANKET_GRAMMAR)}
${PELT_WGSL}
${peltWgsl('napGrown', NAP_PELT)}
${FRINGE_WGSL}
struct Worn {
  at: vec4f,
  turn: vec4f,
  clip: vec4f,
  falls: vec4f,
  seen: vec4f,
  mesh: vec4f,
}

@group(1) @binding(0) var<storage, read> net: array<vec4f>;
@group(1) @binding(1) var<uniform> worn: array<Worn, ${PONCHO_COPIES}>;
@group(1) @binding(2) var grit: texture_3d<f32>;
@group(1) @binding(3) var gritSampler: sampler;
@group(1) @binding(4) var<storage, read> tassels: array<array<vec4f, 2>>;
@group(1) @binding(5) var<storage, read> limbs: array<array<vec4f, 2>>;

const LAYERS = ${PONCHO_LAYERS.faces + PONCHO_LAYERS.shells}u;
${table('vec2f', 'STRIPE_SPANS', starts.map((start, place) => `vec2f(${f(start)}, ${f(ends[place]!)})`))}
${table('vec4f', 'STRIPE_DYES', PONCHO_STRIPES.map(({ dye, nap }) => `vec4f(${[...dye, nap].map(f).join(', ')})`))}
${table('f32', 'STRIPE_FLECKS', PONCHO_STRIPES.map(({ flecks }) => f(flecks)))}

struct Laid {
  at: vec3f,
  across: vec3f,
  down: vec3f,
  bends: vec3f,
}

fn netAt(copy: u32, panel: u32, column: i32, row: i32) -> vec3f {
  let c = u32(clamp(column + ${PONCHO_NET.rim}, 0, ${PONCHO_STRIDE.columns - 1}));
  let r = u32(clamp(row + ${PONCHO_NET.rim}, 0, ${PONCHO_STRIDE.rows - 1}));
  return net[((copy * 2u + panel) * ${PONCHO_STRIDE.rows}u + r) * ${PONCHO_STRIDE.columns}u + c].xyz;
}

fn clothAt(copy: u32, panel: u32, place: vec2f) -> Laid {
  let g = clamp(place / ${f(PONCHO.cell)}, vec2f(0.0), vec2f(${f(PONCHO_NET.columns)}, ${f(PONCHO_NET.rows)}));
  let base = min(floor(g), vec2f(${f(PONCHO_NET.columns - 1)}, ${f(PONCHO_NET.rows - 1)}));
  let t = g - base;
  let t2 = t * t;
  let t3 = t2 * t;
  let w = array<vec2f, 4>(0.5 * (-t3 + 2.0 * t2 - t), 0.5 * (3.0 * t3 - 5.0 * t2 + 2.0), 0.5 * (-3.0 * t3 + 4.0 * t2 + t), 0.5 * (t3 - t2));
  let d = array<vec2f, 4>(0.5 * (-3.0 * t2 + 4.0 * t - 1.0), 0.5 * (9.0 * t2 - 10.0 * t), 0.5 * (-9.0 * t2 + 8.0 * t + 1.0), 0.5 * (3.0 * t2 - 2.0 * t));
  let b = array<vec2f, 4>(1.0 - t, 3.0 * t - 2.0, 1.0 - 3.0 * t, t);
  var laid = Laid(vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0));
  for (var row = 0; row < 4; row++) {
    for (var column = 0; column < 4; column++) {
      let p = netAt(copy, panel, i32(base.x) + column - 1, i32(base.y) + row - 1);
      laid.at += p * (w[column].x * w[row].y);
      laid.across += p * (d[column].x * w[row].y);
      laid.down += p * (w[column].x * d[row].y);
      laid.bends += p * (b[column].x * w[row].y + w[column].x * b[row].y);
    }
  }
  laid.across /= ${f(PONCHO.cell)};
  laid.down /= ${f(PONCHO.cell)};
  laid.bends /= ${f(PONCHO.cell)};
  return laid;
}

fn outOfBody(copy: u32, place: vec3f, clear: f32) -> vec3f {
  var at = place;
  for (var limb = copy * ${PONCHO_LIMBS}u; limb < copy * ${PONCHO_LIMBS}u + u32(worn[copy].mesh.w); limb++) {
    let starts = limbs[limb][0];
    let ends = limbs[limb][1];
    let bone = ends.xyz - starts.xyz;
    let share = clamp(dot(at - starts.xyz, bone) / max(dot(bone, bone), 1e-8), 0.0, 1.0);
    let away = at - starts.xyz - bone * share;
    let far = max(length(away), 1e-5);
    at += away / far * max(mix(starts.w, ends.w, share) + clear - far, 0.0);
  }
  return at;
}

fn outOfCloth(laid: Laid) -> vec3f {
  let out = cross(laid.across, laid.down);
  return out / max(length(out), 1e-6);
}

fn foldedShade(laid: Laid, out: vec3f) -> f32 {
  let closes = dot(laid.bends, out) * ${f(L.folds.closes)};
  return clamp(1.0 - closes / (1.0 + abs(closes)), ${f(L.folds.least)}, 1.25);
}

fn offTheSeam(panel: u32, across: f32) -> f32 {
  return select(across, across - ${f(PIECES.wide)}, panel == 1u);
}

struct Dyed {
  dye: vec3f,
  nap: f32,
  flecks: f32,
}

fn dyedOver(out: f32, wide: f32) -> Dyed {
  let low = out - 0.5 * wide;
  let high = out + 0.5 * wide;
  var dyed = vec4f(0.0);
  var flecks = 0.0;
  for (var stripe = 0; stripe < ${PONCHO_STRIPES.length}; stripe++) {
    let span = STRIPE_SPANS[stripe];
    let share = max(min(high, span.y) - max(low, select(span.x, -1.0, stripe == 0)), 0.0) / wide;
    dyed += STRIPE_DYES[stripe] * share;
    flecks += STRIPE_FLECKS[stripe] * share;
  }
  return Dyed(dyed.rgb, dyed.a, flecks);
}

fn chanceOf(cell: vec2f, seed: u32) -> f32 {
  return f32(hash3(vec3i(vec2i(floor(cell)), 0), seed) >> 12u) / 1048575.0;
}

fn woolAt(spot: Spot, pixel: f32) -> Dyed {
  let strays = gritOn(spot, ${f(1 / (L.ragged.metres * 4))}).w * ${f(L.ragged.by)} * stillSeen(${f(L.ragged.metres)}, pixel);
  var dyed = dyedOver(abs(spot.at.x) + strays, max(pixel, 0.0008));
  let yarn = vec2f(spot.at.x / ${f(L.yarn.metres)}, spot.at.z / ${f(L.yarn.metres * 9)});
  let chance = (chanceOf(yarn + vec2f(0.0, chanceOf(yarn.xx, 3u) * 7.0), 5u) - 0.5) * stillSeen(${f(L.yarn.metres)}, pixel);
  dyed.dye *= 1.0 + chance * 2.0 * (${f(L.yarn.tone)} + ${f(L.yarn.warms)} * vec3f(1.0, 0.0, -1.0));
  let peeks = gritOn(Spot(spot.at * vec3f(0.7, 1.0, 1.05), spot.across * vec3f(0.7, 1.0, 1.05), spot.down * vec3f(0.7, 1.0, 1.05)), ${f(1 / (L.flecks.metres * 4))}).w;
  let shown = stillSeen(${f(L.flecks.metres)}, pixel);
  let fleck = dyed.flecks * mix(0.16, smoothstep(${f(L.flecks.from)}, ${f(L.flecks.to)}, peeks), shown);
  dyed.dye = mix(dyed.dye, STRIPE_DYES[0].rgb * ${f(L.flecks.paler)}, fleck);
  return dyed;
}

struct ClothOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) fromLens: vec3f,
  @location(2) normal: vec3f,
  @location(3) spot: vec3f,
  @location(4) shade: f32,
  @location(5) high: f32,
  @location(6) @interpolate(flat) which: vec2u,
}

fn seenAs(local: vec3f, copy: u32) -> vec3f {
  return worn[copy].at.xyz + turnedBy(worn[copy].turn, local);
}

fn beforeTheSkin(world: vec3f, outward: vec3f, isOuter: bool) -> vec4f {
  let clip = frame.viewProjection * vec4f(world, 1.0);
  let toLens = frame.camera.xyz - world;
  let away = length(toLens);
  let faces = select(0.0, smoothstep(0.0, 0.3, dot(outward, toLens) / away), isOuter);
  let nearer = frame.viewProjection * vec4f(world + toLens / away * min(${f(L.covers)} * faces, 0.2 * away), 1.0);
  return vec4f(clip.xy, nearer.z / nearer.w * clip.w, clip.w);
}

fn liesAt(laid: Laid, out: vec3f, copy: u32) -> vec3f {
  let falls = worn[copy].falls.xyz;
  let along = falls - out * dot(falls, out);
  return along + 0.25 * normalize(laid.across);
}

@vertex
fn clothVertex(@location(0) corner: vec4f, @builtin(instance_index) instance: u32) -> ClothOut {
  let copy = instance / LAYERS;
  let layer = instance % LAYERS;
  let panel = u32(corner.w);
  let size = worn[copy].at.w;
  var laid = clothAt(copy, panel, corner.xy);
  laid.at = outOfBody(copy, laid.at, (0.5 * ${f(PONCHO.thick)} + worn[copy].mesh.z) * size);
  let out = outOfCloth(laid);
  let lies = liesAt(laid, out, copy);
  let middle = offTheSeam(panel, corner.x);
  let high = max(f32(layer) - 1.0, 0.0) / ${f(PONCHO_LAYERS.shells)};
  let raised = ${f(PONCHO.nap)} * worn[copy].seen.y * high;
  let side = select(1.0, -1.0, layer == 0u);
  let local = laid.at + (out * (side * 0.5 * ${f(PONCHO.thick)} * corner.z + raised) + lies * (raised * high * ${f(L.lies)})) * size;
  let world = seenAs(local, copy);
  let outward = turnedBy(worn[copy].turn, out * side);
  return ClothOut(
    beforeTheSkin(world, outward, layer > 0u),
    world,
    world - frame.camera.xyz,
    outward,
    vec3f(middle, 0.0, corner.y),
    foldedShade(laid, out * side),
    high,
    vec2u(copy, layer),
  );
}

struct Wool {
  albedo: vec3f,
  normal: vec3f,
  shade: f32,
  chance: f32,
}

fn wovenWool(in: ClothOut, facing: vec3f) -> Wool {
  let spot = Spot(in.spot, dpdx(in.spot), dpdy(in.spot));
  let pixel = pixelOf(spot.across, spot.down);
  let grown = blanketGrown(spot, Threads(spot.at.x, spot.at.z, vec2f(spot.across.x, spot.down.x), vec2f(spot.across.z, spot.down.z)), 0.0, ${f(L.worn)}, ${f(L.aged)});
  let dyed = woolAt(spot, pixel);
  let n = tippedBy(grown.climbs, facing, dpdx(in.fromLens), dpdy(in.fromLens));
  let covered = worn[in.which.x].seen.y * dyed.nap;
  let root = mix(1.0, ${f(L.root)}, covered);
  return Wool(dyed.dye * grown.tone * select(root, ${f(L.inside)}, in.which.y == 0u), n, in.shade, 0.5);
}

fn napWool(in: ClothOut, facing: vec3f) -> Wool {
  let spot = Spot(in.spot, dpdx(in.spot), dpdy(in.spot));
  let pixel = pixelOf(spot.across, spot.down);
  let dyed = woolAt(spot, pixel);
  let combed = vec3f(spot.at.x, 0.0, abs(spot.at.z - ${f(PIECES.ridge)}));
  let tuft = napGrown(combed, in.high, in.high / max(dyed.nap, 0.05), 0.7 * pixel, 0.0, ${f(L.worn)}, ${f(L.aged)});
  let left = tuft.tall * dyed.nap - in.high;
  let leans = vec2f(dot(tuft.climbs, spot.across), dot(tuft.climbs, spot.down)) * 0.006;
  let n = tippedBy(leans, facing, dpdx(in.fromLens), dpdy(in.fromLens));
  let deep = in.high / max(dyed.nap, 0.05);
  return Wool(dyed.dye * tuft.tone * mix(${f(L.root)}, ${f(L.tip)}, min(deep, 1.0)), n, select(-1.0, in.shade, left > 0.0), tuft.chance);
}

struct TasselOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) fromLens: vec3f,
  @location(2) normal: vec3f,
  @location(3) strand: vec3f,
  @location(4) along: f32,
  @location(5) round: f32,
  @location(6) @interpolate(flat) which: u32,
  @location(7) @interpolate(flat) out: vec4f,
}

fn tasselWide(along: f32, chance: f32) -> f32 {
  let knot = smoothstep(0.0, ${f(L.tassel.knot[0])}, along) * (1.0 - smoothstep(${f(L.tassel.knot[0])}, ${f(L.tassel.knot[1])}, along));
  return mix(0.8, 1.2, chance) * (1.0 + ${f(L.tassel.swells)} * knot - ${f(L.tassel.tapers)} * along * along);
}

@vertex
fn tasselVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> TasselOut {
  let many = arrayLength(&tassels);
  let copy = instance / many;
  let tassel = tassels[instance % many];
  let panel = u32(tassel[1].x);
  let chance = tassel[1].y;
  let sides = u32(worn[copy].mesh.x);
  let rings = u32(worn[copy].mesh.y);
  let quad = index / 6u;
  let corner = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(0u, 1u))[index % 6u];
  let along = f32(quad / sides + corner.y) / f32(rings);
  let turn = f32((quad % sides + corner.x) % sides) / f32(sides);
  let long = ${f(PONCHO.fringe)} * mix(${f(L.tassel.shortest)}, 1.0, fract(chance * 7.31));
  let out = tassel[0].zw;
  let aside = vec2f(-out.y, out.x);
  let strays = (sin(along * 4.0 + chance * 40.0) - sin(chance * 40.0)) * ${f(L.tassel.strays)} * along;
  let place = tassel[0].xy + out * long * along + aside * strays;
  var laid = clothAt(copy, panel, place);
  laid.at = outOfBody(copy, laid.at, (${f(PONCHO.tassels.wide)} + worn[copy].mesh.z) * worn[copy].at.w);
  let face = outOfCloth(laid);
  let goes = normalize(laid.across * out.x + laid.down * out.y + 1e-6 * laid.down);
  let side = normalize(cross(goes, face));
  let angle = turn * ${f(2 * Math.PI)};
  let round = side * cos(angle) + face * sin(angle);
  let wide = ${f(PONCHO.tassels.wide)} * tasselWide(along, fract(chance * 3.7)) * tasselGrows(tassel[1].z, worn[copy].seen.z);
  let local = laid.at + (round * wide * 0.5 + face * sin(chance * 91.0) * 0.006 * along) * worn[copy].at.w;
  let world = seenAs(local, copy);
  return TasselOut(
    frame.viewProjection * vec4f(world, 1.0),
    world,
    world - frame.camera.xyz,
    turnedBy(worn[copy].turn, round),
    turnedBy(worn[copy].turn, goes),
    along,
    f32(quad % sides + corner.x) / f32(sides),
    copy,
    vec4f(offTheSeam(panel, tassel[0].x), tassel[0].y, chance, long),
  );
}

fn tasselWool(in: TasselOut, facing: vec3f) -> Wool {
  let chance = in.out.z;
  let pixel = pixelOf(dpdx(in.fromLens), dpdy(in.fromLens));
  let hair = floor(in.round * ${f(L.tassel.hairs)});
  let cut = mix(${f(L.tassel.frays[0])}, ${f(L.tassel.frays[1])}, chanceOf(vec2f(hair, chance * 977.0), 9u));
  let shown = stillSeen(${f(PONCHO.tassels.wide)}, pixel);
  let twist = sin((in.round + in.along * in.out.w / ${f(L.tassel.twist)}) * ${f(4 * Math.PI)});
  let strand = sin(in.round * ${f(2 * Math.PI * 14)} + in.along * 30.0);
  let fine = stillSeen(0.0012, pixel);
  let dyed = dyedOver(abs(in.out.x), max(pixel, ${f(PONCHO.tassels.wide)}));
  let tone = (1.0 + 0.24 * twist * shown + 0.12 * strand * fine) * mix(0.72, 1.12, chance) * mix(0.8, 1.08, in.along);
  let n = normalize(facing + in.strand * twist * shown * 0.35);
  return Wool(dyed.dye * tone, n, select(1.0, -1.0, shown > 0.5 && in.along > cut), chance);
}
`;

export const WOOL_LIGHT_WGSL = `
fn woolLit(world: vec3f, wool: Wool, seed: f32) -> vec3f {
  smallShadowStartsAt = 0.3;
  let toLens = normalize(frame.camera.xyz - world);
  let up = normalize(world);
  let lit = litWhereItStands(world, wool.normal, wool.albedo, seed);
  let key = normalize(up * 0.8 + toLens);
  let carried = vec3f(0.2, 0.18, 0.15) * mix(0.45, 1.0, max(dot(wool.normal, key), 0.0));
  let edge = pow(1.0 - clamp(dot(wool.normal, toLens), 0.0, 1.0), ${f(L.fuzz.edge)});
  let bright = dot(lit, vec3f(0.2126, 0.7152, 0.0722));
  let glows = wool.albedo * edge * (${f(L.fuzz.sunned)} * bright / max(dot(wool.albedo, vec3f(0.2126, 0.7152, 0.0722)), 0.02) + ${f(L.fuzz.sky)} * carried);
  return max(lit, wool.albedo * carried) * wool.shade + glows;
}
`;

const gone = (world: string, which: string): string => `select(dot(${world}, worn[${which}].clip.xyz) + worn[${which}].clip.w < 0.0 || cutAway(${world}), isOwnGone(${world}, in.clip.xy), worn[${which}].seen.w > 0.5)`;

export const PONCHO_FRAGMENTS_WGSL = `
@fragment
fn clothFragment(in: ClothOut) -> @location(0) vec4f {
  let facing = normalize(in.normal);
  let wool = wovenWool(in, facing);
  if (${gone('in.world', 'in.which.x')}) {
    discard;
  }
  return vec4f(woolLit(in.world, wool, interleaved(in.clip.xy, 0.0)), 1.0);
}

@fragment
fn napFragment(in: ClothOut) -> @location(0) vec4f {
  let facing = normalize(in.normal);
  let wool = napWool(in, facing);
  if (wool.shade < 0.0 || ${gone('in.world', 'in.which.x')}) {
    discard;
  }
  return vec4f(woolLit(in.world, wool, interleaved(in.clip.xy, 0.0)), 1.0);
}

@fragment
fn tasselFragment(in: TasselOut) -> @location(0) vec4f {
  let wool = tasselWool(in, normalize(in.normal));
  if (wool.shade < 0.0 || ${gone('in.world', 'in.which')}) {
    discard;
  }
  return vec4f(woolLit(in.world, wool, interleaved(in.clip.xy, 0.0)), 1.0);
}
`;

export const ponchoWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${INTERLEAVED_WGSL}
${OWN_BODY_WGSL}
${BODY_LIGHT_WGSL}
${PONCHO_BODY_WGSL}
${WOOL_LIGHT_WGSL}
${PONCHO_FRAGMENTS_WGSL}
`;
