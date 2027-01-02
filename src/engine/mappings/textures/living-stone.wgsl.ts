/** @central The skin of every rock that stands in the open: its stone (materials/stone.ts) and what years in one place do to it: rain streaks down steep faces, lichen on dry light ones, dark hollows, pale worn edges, and the moss wood wears too (living-moss.wgsl.ts). It knows no mesh and no planet. `stoneAmongTreesWgsl` is the same for a shader that already has what a tree wears (living-tree.wgsl.ts). It asks for a place on the rock in metres, y upright, for the two colours the stone goes between, its stain, how `mossy` and how `crusted` with lichen it may become, and for how the spot stands: its normal, how the world moves over one pixel, how much it faces up, how high it is over the ground, how `deep` it lies among the layers of the shape from 0 in a cut over a half to 1 on a crest, its bed as a `course`, and how `damp`, `shaded` and `aged` its place is. `STONE_BEDDED` wears the sandstone list, `STONE_FALLEN` the iron one of a meteor, `STONE_WHOLE` the boulder one. `open` is how much of the sky the spot sees. Where moss hides the stone wholly, the stone is not worked out; beyond a few metres its finer layers are let go a little sooner (thrift.wgsl.ts), up to `thriftiest`, for more than that leaves a cliff as smooth as dough; each patch of weather goes with its own size too, so from far away two looks at the grit are left. */
import { f, vec3 } from '../../math/wgsl-values.ts';
import { LIVING_MOSS, LIVING_MOSS_WGSL } from './living-moss.wgsl.ts';
import { GROWN_WGSL, heapedKitWgsl, layeredWgsl, type MaterialKit } from './material-grammar.wgsl.ts';
import { lumpedWgsl } from './lumps.wgsl.ts';
import { THRIFT_WGSL } from './thrift.wgsl.ts';
import { BOULDER_GRAMMAR, METEOR_GRAMMAR, SANDSTONE_GRAMMAR } from './materials/stone.ts';

export const LIVING_STONE = {
  varies: { middle: 0.33, broad: 0.8, clump: 0.45 },
  cut: [0.16, 0.5],
  cutLight: 0.3,
  crest: { from: [0.56, 0.85], pales: 0.18 },
  rain: { narrow: 1.5, long: 0.07, from: [0.02, 0.4], steep: [0.75, 0.35], share: 0.55 },
  lichen: { paint: [0.42, 0.45, 0.33], rust: [0.5, 0.27, 0.07], perMetre: 5.5, from: [0.2, 0.34], share: 0.7, rusty: [0.1, 0.2], shuns: 0.6 },
  ledgesFirst: 0.12,
  thriftiest: 1.5,
} as const;

const GRIT_CELLS = 4;
const { varies, cut, crest, rain, lichen } = LIVING_STONE;
const { patches, clumps, comes: [COMES], nears, ragged, shades } = LIVING_MOSS;

const LIVING_STONE_WGSL = `
const STONE_WHOLE = 0u;
const STONE_BEDDED = 1u;
const STONE_FALLEN = 2u;

struct StonePaint {
  deep: vec3f,
  lit: vec3f,
  stain: vec3f,
  moss: vec3f,
  mossy: f32,
  crusted: f32,
}

struct StoneStance {
  n: vec3f,
  across: vec3f,
  down: vec3f,
  facesUp: f32,
  metresUp: f32,
  deep: f32,
  damp: f32,
  shaded: f32,
  aged: f32,
}

struct LivingStone {
  paint: vec3f,
  normal: vec3f,
  open: f32,
  moss: f32,
}

fn gritStill(spot: Spot, often: f32, pixel: f32) -> f32 {
  let seen = stillSeen(${f(1 / GRIT_CELLS)} / often, pixel);
  if (seen <= 0.0) {
    return 0.0;
  }
  return gritOn(spot, often).w * seen;
}

fn livingStone(spot: Spot, made: u32, course: Spot, colours: StonePaint, stance: StoneStance) -> LivingStone {
  let broad = gritOn(spot, ${f(patches.perMetre)}).w;
  let pixel = pixelOf(spot.across, spot.down);
  let clump = gritStill(spot, ${f(clumps.perMetre)}, pixel);
  let clear = smoothstep(${cut.map(f).join(', ')}, stance.deep);
  let open = mix(${f(LIVING_STONE.cutLight)}, 1.0, clear);
  let steep = smoothstep(${rain.steep.map(f).join(', ')}, abs(stance.facesUp));
  let held = mossHolds(MossStand(colours.mossy, stance.facesUp, stance.metresUp, stance.damp, stance.shaded), broad, clump) + ${f(LIVING_STONE.ledgesFirst)} * (1.0 - clear);
  let isMossy = held > ${f(COMES - nears - 0.3 * ragged)};
  var cover = MossCover(vec3f(0.0), vec2f(0.0), 0.0, 0.0);
  if (isMossy) {
    cover = mossCover(mossGrown(spot, Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0))), colours.moss, held, broad, clump, stance.facesUp);
  }
  if (cover.share >= 1.0) {
    return LivingStone(cover.paint, tippedBy(cover.climbs, stance.n, stance.across, stance.down), open, 1.0);
  }
  let thrift = min(thriftOf(pixel), ${f(LIVING_STONE.thriftiest)});
  var grown: Grown;
  if (made == STONE_BEDDED) {
    grown = sandstoneGrown(thriftily(course, thrift), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), stance.damp, 0.0, stance.aged);
  } else if (made == STONE_FALLEN) {
    grown = meteorGrown(thriftily(spot, thrift), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), stance.damp, 0.0, stance.aged);
  } else {
    grown = boulderGrown(thriftily(spot, thrift), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), stance.damp, 0.0, stance.aged);
  }
  grown.climbs /= thrift;
  let share = clamp(${f(varies.middle)} + ${f(varies.broad)} * broad + ${f(varies.clump)} * clump, 0.0, 1.0);
  var paint = mix(colours.deep, colours.lit, share) * grown.tone * open * (1.0 + ${f(crest.pales)} * smoothstep(${crest.from.map(f).join(', ')}, stance.deep));
  let streak = gritStill(scaledSpot(spot, vec3f(${f(rain.narrow)}, ${f(rain.long)}, ${f(rain.narrow)})), 1.0, pixel * ${f(rain.narrow)});
  paint = mix(paint, colours.stain * grown.tone, ${f(rain.share)} * steep * smoothstep(${rain.from.map(f).join(', ')}, streak + 0.3 * broad));
  let crust = gritStill(spot, ${f(lichen.perMetre)}, pixel);
  let crusted = ${f(lichen.share)} * colours.crusted * smoothstep(${lichen.from.map(f).join(', ')}, crust + 0.5 * clump) * clear * (1.0 - ${f(lichen.shuns)} * stance.shaded);
  paint = mix(paint, mix(${vec3(lichen.paint)}, ${vec3(lichen.rust)}, smoothstep(${lichen.rusty.map(f).join(', ')}, broad - 0.5 * clump)) * grown.tone, crusted);
  paint = mix(paint * (1.0 - ${f(shades)} * cover.beside), cover.paint, cover.share);
  let climbs = mix(grown.climbs, grown.climbs * 0.35 + cover.climbs, cover.share);
  return LivingStone(paint, tippedBy(climbs, stance.n, stance.across, stance.down), open, cover.share);
}
`;

const STONE_SKINS_WGSL = `${THRIFT_WGSL}${layeredWgsl('boulderGrown', BOULDER_GRAMMAR)}${layeredWgsl('sandstoneGrown', SANDSTONE_GRAMMAR)}${layeredWgsl('meteorGrown', METEOR_GRAMMAR)}`;

export const livingStoneWgsl = (kit: MaterialKit = {}): string => `${heapedKitWgsl(kit)}${GROWN_WGSL}${STONE_SKINS_WGSL}${LIVING_MOSS_WGSL}${LIVING_STONE_WGSL}`;
export const stoneAmongTreesWgsl = (sampler = 'gritSampler'): string => `${lumpedWgsl(sampler)}${STONE_SKINS_WGSL}${LIVING_STONE_WGSL}`;
