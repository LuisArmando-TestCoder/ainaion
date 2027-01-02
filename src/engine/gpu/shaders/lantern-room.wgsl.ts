/** @central The things of the lantern rooms: how each of their paints looks by the light of the room's own lamps (lantern-room-light.wgsl.ts). Brass, wood, wool, clay, iron and plastic each wear a grammar of mappings/textures, counted from the piece itself; the rug is a mandala of points worked out for every knot; a cassette has its label, its window and its reels; and behind the glass of a lava lamp the ray goes on until it meets the wax. All of it settles into its mean when a pixel grows wider than it. The glass of the oil lamps is left to the air (lantern-air.wgsl.ts). */
import { CORNER_SETTLES_WGSL, opennessOf } from '../../mappings/geometry/index.ts';
import { GROWN_WGSL, type LayeredGrammar, layeredWgsl, LEATHER_GRAMMAR, METAL_GRAMMAR, PILE_GRAMMAR, POTTERY_GRAMMAR, ringedKitWgsl, SAWN_WGSL, THRIFT_WGSL, TIMBER_GRAMMAR } from '../../mappings/textures/index.ts';
import { lumpedWgsl } from '../../mappings/textures/lumps.wgsl.ts';
import { LAVA_WAX, LAVA_WAX_WGSL, MATERIALS_WGSL } from '../../techniques/index.ts';
import { LANTERN_ROOM } from '../../world/cave/lantern-room.ts';
import { LANTERN_PAINTS, type LanternPaint, LAVA_GLASS, SCREEN_LATTICE } from '../../world/cave/lantern-things.ts';
import { linearOf } from '../../world/colour.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { CAVE_LIGHT } from './cave-light.wgsl.ts';
import { LANTERN_ROOM_LIGHT_WGSL } from './lantern-room-light.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

const isPaint = (paint: LanternPaint): string => `${LANTERN_PAINTS.indexOf(paint)}`;
const hex = (colour: string): string => vec3(linearOf(colour));

export const LANTERN_ROOM_LOOK = {
  glow: { lava: 1.1, wax: 2.5, liquid: 0.42, ember: 7, lens: 9, candle: 2.2 },
  ember: { quick: 1.7, slow: 0.63, by: 0.35 },
  rug: { narrows: 0.128, bites: 0.13, outline: 0.011, dot: 0.022, knot: 0.0066, fringe: 0.011, pale: '#eadab6' },
  seated: 0.35,
  reflects: 0.5,
  gleams: { most: 4, share: 0.25 },
} as const;

const SKINS = { metal: METAL_GRAMMAR, timber: TIMBER_GRAMMAR, pile: PILE_GRAMMAR, pottery: POTTERY_GRAMMAR, leather: LEATHER_GRAMMAR } as const satisfies Readonly<Record<string, LayeredGrammar>>;
const KIT = { sampler: 'grainSampler', threads: true } as const;
const K = LANTERN_ROOM_LOOK;
const [low, belly, high] = LAVA_GLASS.radii;

export const LANTERN_CORNER_WGSL = `
struct ThingIn {
  @location(0) at: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec2f,
  @location(3) within: vec2f,
  @location(4) sinks: vec4f,
  @location(5) rests: vec4f,
  @location(6) place: vec4f,
  @location(7) ahead: vec4f,
  @location(8) up: vec4f,
  @location(9) tint: vec4f,
  @location(10) lit: vec4f,
}

struct ThingOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) normal: vec3f,
  @location(2) inThing: vec3f,
  @location(3) within: vec2f,
  @location(4) @interpolate(flat) paint: i32,
  @location(5) @interpolate(flat) own: f32,
  @location(6) @interpolate(flat) tint: vec3f,
  @location(7) @interpolate(flat) lit: vec3f,
  @location(8) @interpolate(flat) eye: vec3f,
  @location(9) world: vec3f,
  @location(10) @interpolate(flat) up: vec3f,
  @location(11) ownNormal: vec3f,
}

${CORNER_SETTLES_WGSL}
fn standing(in: ThingIn, isGlass: bool) -> ThingOut {
  let aside = normalize(cross(in.up.xyz, in.ahead.xyz));
  let stands = mat3x3f(in.ahead.xyz, in.up.xyz, aside);
  let settled = settledCorner(in.at, in.normal, in.sinks, in.rests.xyz, distance(in.place.xyz + stands * in.at, cave.eye.xyz));
  let local = in.place.xyz + stands * settled.at;
  let world = caveWorld(local);
  let paint = i32(round(in.paint.x));
  var out: ThingOut;
  out.clip = select(vec4f(0.0, 0.0, -1.0, 1.0), frame.viewProjection * vec4f(world, 1.0), (paint == ${isPaint('glass')}) == isGlass);
  out.local = local;
  out.normal = stands * settled.normal;
  out.inThing = settled.at;
  out.within = in.within;
  out.paint = paint;
  out.own = fract(in.paint.y + in.place.w);
  out.tint = in.tint.rgb;
  out.lit = in.lit.rgb;
  out.eye = (cave.eye.xyz - in.place.xyz) * stands;
  out.world = world;
  out.up = in.up.xyz;
  out.ownNormal = settled.normal;
  return out;
}
`;

export const LANTERN_ROOM_WGSL = `
${CAVE_COMMON_WGSL}
@group(0) @binding(4) var grainSampler: sampler;
@group(0) @binding(7) var grit: texture_3d<f32>;
@group(0) @binding(8) var lumps: texture_3d<f32>;
${GRADIENT_NOISE_WGSL}${ringedKitWgsl(KIT)}${lumpedWgsl(KIT.sampler)}${SAWN_WGSL}${THRIFT_WGSL}
${GROWN_WGSL}${Object.entries(SKINS).map(([name, grammar]) => layeredWgsl(`${name}Skin`, grammar)).join('')}
${MATERIALS_WGSL}${INTERLEAVED_WGSL}${LAVA_WAX_WGSL}${LANTERN_ROOM_LIGHT_WGSL}${LANTERN_CORNER_WGSL}
@vertex
fn thingVertex(in: ThingIn) -> ThingOut {
  return standing(in, false);
}

struct Look {
  paint: vec3f,
  made: Material,
  metal: f32,
  shines: vec3f,
  climbs: vec2f,
}

fn smoothOver(off: f32, pixel: f32) -> f32 {
  return smoothstep(-0.5, 0.5, off / max(pixel, 1e-5));
}

fn plainLook(paint: vec3f, made: Material, grown: Grown) -> Look {
  return Look(paint * max(grown.tone, vec3f(0.0)), made, 0.0, vec3f(0.0), grown.climbs);
}

fn pointEdge(nth: f32, round: f32) -> f32 {
  let points = max(room.rug.y * 2.0 - nth * 4.0, 6.0);
  return room.rug.x * (1.0 - nth * ${f(K.rug.narrows)}) * (1.0 - ${f(K.rug.bites)} * abs(sin(0.5 * points * round)));
}

fn mandala(on: vec2f, pixel: f32) -> vec3f {
  let knots = stillSeen(${f(K.rug.knot)}, pixel);
  let at = mix(on, (floor(on / ${f(K.rug.knot)}) + 0.5) * ${f(K.rug.knot)}, step(0.5, knots));
  let out = length(at);
  let round = atan2(at.y, at.x);
  let soft = max(pixel, 0.002);
  var wool = ${hex(K.rug.pale)};
  for (var ring = 0; ring < ${6}; ring++) {
    let nth = f32(ring);
    let edge = pointEdge(nth, round);
    let inside = edge - out;
    wool = mix(wool, room.rings[6 - ring].rgb, smoothOver(inside, soft));
    wool = mix(wool, ${hex(K.rug.pale)}, smoothOver(${f(K.rug.outline)} - abs(inside - ${f(K.rug.outline * 1.6)}), soft) * 0.85);
    let beads = max(room.rug.y * 2.0 - nth * 4.0, 6.0) * 2.0;
    let middle = room.rug.x * (1.0 - (nth + 0.62) * ${f(K.rug.narrows)}) * ${f(1 - K.rug.bites * 0.5)};
    let turn = (fract(round / ${f(2 * Math.PI)} * beads) - 0.5) / beads * ${f(2 * Math.PI)};
    let bead = ${f(K.rug.dot)} - length(vec2f(out - middle, turn * middle));
    wool = mix(wool, room.rings[(8 - ring) % 7].rgb, smoothOver(bead, soft));
  }
  let sun = room.rug.x * 0.17 * (1.0 - 0.28 * abs(sin(round * 5.0)));
  wool = mix(wool, room.rings[0].rgb, smoothOver(sun - out, soft));
  return mix(wool, room.rings[4].rgb, smoothOver(sun * 0.5 - out, soft));
}

fn cassetteFace(on: vec2f, up: f32, ink: vec3f, own: f32, pixel: f32) -> vec4f {
  let shell = mix(vec3f(0.012, 0.011, 0.014), vec3f(0.55, 0.5, 0.42), step(0.72, own));
  if (up < 0.5) {
    return vec4f(shell, 0.0);
  }
  let soft = max(pixel, 0.00015);
  let label = smoothOver(min(0.044 - abs(on.y), 0.0185 - abs(on.x + 0.0075)), soft);
  var paint = mix(shell, vec3f(0.82, 0.75, 0.6), label);
  let stripe = smoothOver(0.0052 - abs(on.x + 0.0005), soft) + smoothOver(0.0011 - abs(on.x - 0.0078), soft);
  paint = mix(paint, ink, label * min(stripe, 1.0));
  let line = abs(fract((on.x + 0.026) / 0.0052) - 0.5) * 0.0052;
  let written = smoothOver(0.0004 - abs(line - 0.0007 * sin(on.y * 900.0 + sin(on.y * 310.0) * 3.0 + own * 40.0)), soft) * step(on.x, -0.0105) * step(abs(on.y), 0.036 * (0.6 + 0.4 * fract(own * 9.0))) * stillSeen(0.0012, pixel);
  paint = mix(paint, vec3f(0.02, 0.02, 0.09), label * written * 0.8);
  let reel = length(vec2f(on.x + 0.0005, abs(on.y) - 0.0212));
  let window = smoothOver(min(0.0195 - abs(on.y), 0.0048 - abs(on.x + 0.0005)), soft);
  let side = select(0.0, 1.0, on.y > 0.0);
  let tape = smoothOver(mix(0.022, 0.0125, abs(side - fract(own * 5.3))) - length(vec2f(on.x + 0.0005, abs(on.y) - 0.0212)), soft);
  paint = mix(paint, mix(vec3f(0.05, 0.05, 0.06), vec3f(0.055, 0.022, 0.01), tape), window);
  let hub = smoothOver(0.0056 - reel, soft);
  let round = atan2(abs(on.y) - 0.0212, on.x + 0.0005);
  let teeth = smoothOver(reel - 0.0036 - 0.0012 * step(0.6, cos(round * 6.0)), soft);
  paint = mix(paint, mix(vec3f(0.004), vec3f(0.8), teeth), hub);
  let screw = smoothOver(0.0018 - length(abs(on) - vec2f(0.0285, 0.0465)), soft);
  return vec4f(mix(paint, vec3f(0.3), screw), window * (1.0 - hub));
}

fn lavaGlass(in: ThingOut, pixel: f32) -> vec3f {
  let way = normalize(normalize(in.inThing - in.eye) - 0.22 * normalize(in.ownNormal));
  let level = max(dot(way.xz, way.xz), 1e-4);
  let wide = mix(${f(low)}, ${f(belly)}, smoothstep(${f(LAVA_GLASS.from)}, ${f(LAVA_GLASS.belly)}, in.inThing.y)) * (1.0 - ${f(1 - high / belly)} * smoothstep(${f(LAVA_GLASS.belly)}, ${f(LAVA_GLASS.to)}, in.inThing.y));
  let back = dot(in.inThing.xz, way.xz);
  let chord = (-back + sqrt(max(back * back + level * (wide * wide - dot(in.inThing.xz, in.inThing.xz)), 0.0))) / level;
  let ends = select((${f(LAVA_GLASS.from)} - in.inThing.y) / min(way.y, -1e-4), (${f(LAVA_GLASS.to)} - in.inThing.y) / max(way.y, 1e-4), way.y > 0.0);
  let bright = max(in.tint.r, max(in.tint.g, in.tint.b));
  let hue = in.tint / max(bright, 1e-3);
  let warms = 0.3 + 1.5 * exp(-max(in.inThing.y - ${f(LAVA_GLASS.from)}, 0.0) * 9.0);
  let liquid = hue * hue * warms * ${f(K.glow.liquid)};
  let shown = stillSeen(0.03, pixel);
  let mean = mix(liquid, mix(hue, vec3f(1.0), 0.15) * ${f(K.glow.wax)} * 0.6, ${f(LAVA_WAX.mean)});
  if (shown <= 0.0) {
    return mean * ${f(K.glow.lava)};
  }
  let seen = waxSeen(in.inThing, way, clamp(min(chord, ends), 0.0, ${f(LAVA_WAX.long)}), frame.camera.w, in.own);
  let round = 0.45 + 0.55 * seen.facing;
  let wax = mix(hue, vec3f(1.0, 0.95, 0.8), 0.08 + 0.42 * seen.heat * seen.facing) * (0.35 + 0.75 * seen.heat) * round * ${f(K.glow.wax)};
  let near = liquid + hue * 0.5 * exp(-seen.passed * 130.0);
  return mix(mean, mix(near, wax, seen.met), shown) * ${f(K.glow.lava)};
}

fn lookOf(in: ThingOut, pixel: f32) -> Look {
  let thrift = thriftOf(pixel);
  let spot = thriftily(Spot(vec3f(in.within.x + in.own * 3.1, in.own * 0.7, in.within.y + in.own * 7.7), vec3f(dpdx(in.within.x), 0.0, dpdx(in.within.y)), vec3f(dpdy(in.within.x), 0.0, dpdy(in.within.y))), thrift);
  let threads = Threads(spot.at.x, spot.at.z, vec2f(spot.across.x, spot.down.x), vec2f(spot.across.z, spot.down.z));
  var look: Look;
  switch (in.paint) {
    case ${isPaint('brass')}: {
      look = plainLook(vec3f(0.83, 0.52, 0.2), Material(0.34, 0.6), metalSkin(spot, threads, 0.1, 0.55, 0.6));
      look.metal = 1.0;
    }
    case ${isPaint('tin')}: {
      look = plainLook(vec3f(0.62, 0.6, 0.56), Material(0.3, 0.55), metalSkin(spot, threads, 0.1, 0.4, 0.5));
      look.metal = 1.0;
    }
    case ${isPaint('iron')}: {
      look = plainLook(vec3f(0.055, 0.05, 0.05), Material(0.46, 0.2), metalSkin(spot, threads, 0.1, 0.4, 0.35));
      look.metal = 0.6;
    }
    case ${isPaint('timber')}: {
      look = plainLook(mix(vec3f(0.3, 0.13, 0.05), vec3f(0.42, 0.2, 0.075), in.own), Material(0.42, 0.045), timberSkin(cutFrom(spot, vec4f(in.own, fract(in.own * 7.13), fract(in.own * 3.71), fract(in.own * 11.9)), 0.09), threads, 0.05, 0.5, 0.35));
    }
    case ${isPaint('lattice')}: {
      look = Look(vec3f(0.24, 0.11, 0.045), Material(0.5, 0.045), 0.0, vec3f(0.0), vec2f(0.0));
    }
    case ${isPaint('pile')}: {
      look = plainLook(mandala(in.within, pixel), Material(0.95, 0.03), pileSkin(spot, threads, 0.05, 0.35, 0.3));
    }
    case ${isPaint('cassette')}: {
      let face = cassetteFace(in.within, in.ownNormal.y, in.tint, in.own, pixel);
      look = plainLook(face.rgb, Material(mix(0.4, 0.12, face.a), 0.05), leatherSkin(Spot(spot.at * 6.0, spot.across * 6.0, spot.down * 6.0), threads, 0.0, 0.3, 0.0));
      look.climbs *= 0.1;
      look.paint = mix(look.paint, face.rgb, 0.7);
    }
    case ${isPaint('plastic')}: {
      look = Look(mix(vec3f(0.014, 0.013, 0.016), vec3f(0.5, 0.45, 0.38), step(0.72, in.own)), Material(0.42, 0.05), 0.0, vec3f(0.0), vec2f(0.0));
    }
    case ${isPaint('pottery')}: {
      look = plainLook(vec3f(0.03, 0.2, 0.2), Material(0.2, 0.05), potterySkin(spot, threads, 0.0, 0.3, 0.6));
    }
    case ${isPaint('paper')}: {
      look = Look(mix(vec3f(0.55, 0.26, 0.09), vec3f(0.85, 0.82, 0.76), smoothOver(-0.036 - in.inThing.x, pixel)), Material(0.9, 0.03), 0.0, vec3f(0.0), vec2f(0.0));
    }
    case ${isPaint('ember')}: {
      let breathes = flameWavers(${f(K.ember.by)}, frame.camera.w * ${f(K.ember.quick)} + in.own * 9.0, frame.camera.w * ${f(K.ember.slow)});
      look = Look(vec3f(0.12), Material(0.95, 0.03), 0.0, vec3f(1.0, 0.2, 0.03) * ${f(K.glow.ember)} * breathes, vec2f(0.0));
    }
    case ${isPaint('wax')}: {
      look = Look(vec3f(0.8, 0.68, 0.48), Material(0.5, 0.04), 0.0, vec3f(1.0, 0.55, 0.2) * ${f(K.glow.candle)} * smoothstep(0.03, 0.1, in.inThing.y), vec2f(0.0));
    }
    case ${isPaint('lens')}: {
      look = Look(vec3f(0.02), Material(0.1, 0.06), 0.0, in.tint * ${f(K.glow.lens)}, vec2f(0.0));
    }
    default: {
      look = Look(vec3f(0.01), Material(0.08, 0.05), 0.0, lavaGlass(in, pixel), vec2f(0.0));
    }
  }
  look.climbs /= thrift;
  return look;
}

fn isFringe(on: vec2f, pixel: f32, dither: f32) -> f32 {
  let out = length(on) - room.rug.x;
  if (out <= 0.0) {
    return 1.0;
  }
  let strand = abs(fract(atan2(on.y, on.x) * room.rug.x / ${f(K.rug.fringe)}) - 0.5) * 2.0;
  let thin = mix(0.35, step(strand, 0.62 - 0.3 * out / ${f(LANTERN_ROOM.rug.hem)}), stillSeen(${f(K.rug.fringe * 0.5)}, pixel));
  return select(0.0, 1.0, thin > dither * 0.99);
}

@fragment
fn thingFragment(in: ThingOut) -> @location(0) vec4f {
  let across = dpdx(in.local);
  let down = dpdy(in.local);
  let pixel = pixelOf(across, down);
  let pace = pixelOf(vec3f(dpdx(in.within), 0.0), vec3f(dpdy(in.within), 0.0));
  let look = lookOf(in, max(pace, 1e-6));
  let dither = interleaved(in.clip.xy, frame.screen.z % 64.0);
  let isFar = in.paint == ${isPaint('lattice')};
  if (cutAway(in.world) || (isFar && dither < ${f(opennessOf(SCREEN_LATTICE))}) || (in.paint == ${isPaint('pile')} && isFringe(in.within, pixel, dither) < 0.5)) {
    discard;
    return vec4f(0.0);
  }
  let away = cave.eye.xyz - in.local;
  let view = away / max(length(away), 1e-3);
  var n = normalize(in.normal);
  n = select(n, -n, dot(n, view) < 0.0);
  n = tippedBy(look.climbs, n, across, down);
  let depth = room.counts.w;
  let baked = intoDark(in.lit * ${f(CAVE_LIGHT.gain)}, 0.0);
  let above = 0.5 + 0.5 * n.y;
  let warm = (baked * 2.2 * above + mix(paintOf(depth, 1u), vec3f(0.5), 0.3) * ${f(CAVE_LIGHT.ambient)} * 12.0) * look.paint;
  var color = mix(inkedLight(warm, depth, 0.0), warm, 0.5);
  let share = roomReaches(in.local);
  if (share > 0.0) {
    for (var nth = 0u; nth < u32(room.counts.x); nth++) {
      let lamp = lampOn(nth, in.local, n, pixel);
      let facing = max((dot(n, lamp.way) + 0.1) * 0.91, 0.0);
      let gleam = min(gleamOf(look.made, n, view, lamp.way), ${f(K.gleams.most)}) * ${f(K.gleams.share)};
      color += lamp.light * (look.paint * facing * (1.0 - 0.72 * look.metal) + gleam * mix(vec3f(1.0), look.paint * 2.2, look.metal)) * share;
    }
    color += lasersOn(in.local, pixel) * (look.paint * 0.85 + 0.15) * max(dot(n, in.up), 0.0) * share;
  }
  let mirrors = mix(vec3f(glazed(look.made, n, view)), look.paint * ${f(K.reflects)}, look.metal);
  color += mirrors * (caveInk(depth, 0.35 + 0.25 * reflect(-view, n).y) * 0.5 + baked * 0.35);
  return vec4f(color + look.shines, 1.0);
}
`;
