/** @central The skin of a stone that was laid in a wall or a pavement and has stood in the weather since: what it is made of (materials/stone.ts) and what the years did to it, by the same rules as rock in the open (living-stone.wgsl.ts) and with the same moss (living-moss.wgsl.ts). It asks for the spot twice, `lies` in the frame of worked stone, which runs along the courses, and `body` in metres in the building with y upright, so that rain and moss run over the joints while every stone keeps a grain of its own. `joint` is the share of a spot that is mortar, `open` how much weather reaches it, nought indoors. `broken` stone was only split, any other was dressed. Where a spot is mostly mortar only the mortar is worked out, and under full moss neither; from a few metres on finer layers are let go ever sooner (thrift.wgsl.ts), and where the coarsest is lost no layer is asked at all: from there on three looks at the grit are left. `wet` is how much water a spot holds, for whoever makes it gleam. A shader that draws a living tree as well has moss and the tools of a material already and takes `laidStoneBesideTreeWgsl`. */
import { f, vec3 } from '../../math/wgsl-values.ts';
import { LIVING_MOSS, LIVING_MOSS_WGSL } from './living-moss.wgsl.ts';
import { LIVING_STONE } from './living-stone.wgsl.ts';
import { GROWN_WGSL, heapedKitWgsl, type LayeredGrammar, layeredWgsl, type MaterialKit } from './material-grammar.wgsl.ts';
import { lumpedWgsl } from './lumps.wgsl.ts';
import { MOSS_GRAMMAR } from './materials/moss.ts';
import { SEEN_FROM_AFAR } from './seen-from-afar.wgsl.ts';
import { THRIFT, THRIFTILY_WGSL } from './thrift.wgsl.ts';
import { CUT_STONE_GRAMMAR, MORTAR_GRAMMAR, RUBBLE_GRAMMAR, WORKED_STONE_PAINT } from './materials/stone.ts';

export const LAID_STONE = { jointsFirst: 0.22, trodden: 0.5, runsShare: 0.36, mortarFrom: 0.5, indoors: 1, dampens: 0.55, runs: 0.32, mossDries: 0.9, lichen: { share: 0.34, paint: 0.72 }, varies: { broad: 0.3, clump: 0.14 } } as const;

const { rain, lichen } = LIVING_STONE;
const { patches, clumps, comes: [COMES], nears, ragged, shades } = LIVING_MOSS;
const L = LAID_STONE;
const lostFrom = ({ bands }: Pick<LayeredGrammar, 'bands'>): string => f(SEEN_FROM_AFAR.until[1] * Math.max(...bands.map(({ metres }) => metres)));
const PLAIN = 'Grown(vec3f(1.0), vec2f(0.0))';

const LAID_STONE_WGSL = `
struct LaidPaint {
  stone: vec3f,
  mortar: vec3f,
  stain: vec3f,
  moss: vec3f,
  mossy: f32,
}

struct LaidStance {
  n: vec3f,
  across: vec3f,
  down: vec3f,
  facesUp: f32,
  joint: f32,
  open: f32,
  damp: f32,
  shaded: f32,
  aged: f32,
  worn: f32,
  metresUp: f32,
}

struct LaidStone {
  paint: vec3f,
  normal: vec3f,
  moss: f32,
  wet: f32,
}

fn laidStone(lies: Spot, body: Spot, broken: bool, colours: LaidPaint, stance: LaidStance) -> LaidStone {
  let none = Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0));
  let pixel = pixelOf(body.across, body.down);
  let thrift = 1.0 + pow(pixel / ${f(THRIFT.pixel)}, 2.0);
  let lost = pixel * thrift;
  let broad = gritOn(body, ${f(patches.perMetre)}).w;
  let clump = gritOn(body, ${f(clumps.perMetre)}).w;
  let held = mossHolds(MossStand(colours.mossy, stance.facesUp, stance.metresUp, stance.damp, stance.shaded), broad, clump) + ${f(L.jointsFirst)} * stance.joint - ${f(L.indoors)} * (1.0 - stance.open) - ${f(L.trodden)} * stance.worn * (1.0 - stance.joint);
  var cover = MossCover(vec3f(0.0), vec2f(0.0), 0.0, 0.0);
  if (held > ${f(COMES - 0.5 * ragged)}) {
    var grownMoss = ${PLAIN};
    if (lost < ${lostFrom(MOSS_GRAMMAR)}) {
      grownMoss = mossGrown(thriftily(body, thrift), none);
      grownMoss.climbs /= thrift;
    }
    cover = mossCover(grownMoss, colours.moss, held, broad, clump, stance.facesUp);
  } else {
    cover.beside = smoothstep(${f(COMES - nears)}, ${f(COMES)}, held);
  }
  if (cover.share >= 1.0) {
    return LaidStone(cover.paint, tippedBy(cover.climbs, stance.n, stance.across, stance.down), 1.0, 0.0);
  }
  let seen = thriftily(lies, thrift);
  let damp = clamp(stance.damp, 0.0, 1.0);
  let aged = clamp(stance.aged, 0.0, 1.0);
  var grown = ${PLAIN};
  if (lost >= select(${lostFrom(CUT_STONE_GRAMMAR)}, ${lostFrom(RUBBLE_GRAMMAR)}, broken)) {
    grown.climbs = vec2f(0.0);
  } else if (stance.joint > ${f(L.mortarFrom)}) {
    grown = mortarGrown(seen, none, damp, stance.worn, aged);
  } else if (broken) {
    grown = brokenGrown(seen, none, damp, stance.worn, aged);
  } else {
    grown = cutGrown(seen, none, damp, stance.worn, aged);
  }
  grown.climbs /= thrift;
  var paint = mix(colours.stone, colours.mortar, stance.joint) * (1.0 + ${f(L.varies.broad)} * broad + ${f(L.varies.clump)} * clump) * mix(vec3f(1.0), ${vec3(WORKED_STONE_PAINT.aged)}, aged) * grown.tone;
  let steep = smoothstep(${rain.steep.map(f).join(', ')}, abs(stance.facesUp)) * stance.open;
  var runs = 0.0;
  if (steep > 0.0) {
    let streak = gritOn(scaledSpot(body, vec3f(${f(rain.narrow)}, ${f(rain.long)}, ${f(rain.narrow)})), 1.0).w;
    runs = steep * smoothstep(${rain.from.map(f).join(', ')}, streak + 0.3 * broad);
  }
  paint = mix(paint, colours.stain * grown.tone, ${f(L.runsShare)} * runs);
  var crust = 0.0;
  if (pixel * ${f(lichen.perMetre)} < ${f(SEEN_FROM_AFAR.until[1])}) {
    crust = gritOn(body, ${f(lichen.perMetre)}).w;
  }
  let crusted = ${f(L.lichen.share)} * smoothstep(${lichen.from.map(f).join(', ')}, crust + 0.5 * clump) * stance.open * (1.0 - 0.7 * stance.joint) * (1.0 - ${f(lichen.shuns)} * clamp(stance.shaded, 0.0, 1.0)) * (1.0 - 0.8 * stance.worn);
  paint = mix(paint, mix(${vec3(lichen.paint)}, ${vec3(lichen.rust)}, smoothstep(${lichen.rusty.map(f).join(', ')}, broad - 0.5 * clump)) * ${f(L.lichen.paint)} * grown.tone, crusted);
  let wet = clamp(${f(L.runs)} * runs + ${f(L.dampens)} * damp, 0.0, 1.0) * (1.0 - 0.7 * crusted);
  paint *= mix(vec3f(1.0), ${vec3(WORKED_STONE_PAINT.damp)}, 0.5 * wet);
  paint = mix(paint * (1.0 - ${f(shades)} * cover.beside), cover.paint, cover.share);
  let climbs = mix(grown.climbs, grown.climbs * 0.35 + cover.climbs, cover.share);
  return LaidStone(paint, tippedBy(climbs, stance.n, stance.across, stance.down), cover.share, wet * (1.0 - ${f(L.mossDries)} * cover.share));
}
`;

const LAID_ALONE_WGSL = `${THRIFTILY_WGSL}${layeredWgsl('cutGrown', CUT_STONE_GRAMMAR)}${layeredWgsl('brokenGrown', RUBBLE_GRAMMAR)}${layeredWgsl('mortarGrown', MORTAR_GRAMMAR)}`;

export const laidStoneWgsl = (kit: MaterialKit = {}): string => `${heapedKitWgsl(kit)}${GROWN_WGSL}${LAID_ALONE_WGSL}${LIVING_MOSS_WGSL}${LAID_STONE_WGSL}`;

export const laidStoneBesideTreeWgsl = ({ sampler = 'gritSampler' }: Pick<MaterialKit, 'sampler'> = {}): string => `${lumpedWgsl(sampler)}${LAID_ALONE_WGSL}${LAID_STONE_WGSL}`;
