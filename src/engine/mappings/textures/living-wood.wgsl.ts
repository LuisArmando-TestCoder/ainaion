/** @central The skin of every living tree: bark (materials/bark.ts) and what settles on it, moss (living-moss.wgsl.ts) and lichen. Whoever draws a tree calls `livingWood` and nothing else, so a tree that is added later wears all of it from its first day; the lint refuses a bark of its own. It knows no mesh and no planet. It asks for a place in the frame of the limb (x and y from its heart, z along it), divided by `size` so that a giant has larger plates, while its moss keeps the size moss has, for the colours and the habit of the tree (materials/bark-habits.ts), and for how the spot stands: its normal, how the world moves over one pixel, how much it faces up, how high it is over the foot, and what its place and its years are: how `damp` it is from -1 to 1, with nought for a place nobody has told of, how `shaded` from 0 to 1, and the `age` of its wood from 0 to 1. Young wood is smooth and old wood is furrowed. `limbSpot` measures the place and may be called after a branch on the matter of a triangle, since the four pixels that are measured together belong to one triangle. Moss starts in the cuts of the bark. Lichen takes old dry wood that has light. Where moss hides the bark wholly, the bark is not worked out. From far away two looks at the grit are left, which hold the patches and their mean colours. */
import { f, vec3 } from '../../math/wgsl-values.ts';
import { GROWN_WGSL, layeredWgsl, type MaterialKit, materialKitWgsl } from './material-grammar.wgsl.ts';
import { BARK_GRAMMAR } from './materials/bark.ts';
import { BARK_HABITS_WGSL } from './materials/bark-habits.ts';
import { LIVING_MOSS, LIVING_MOSS_WGSL } from './living-moss.wgsl.ts';

export const LIVING_WOOD = {
  patches: LIVING_MOSS.patches,
  clumps: LIVING_MOSS.clumps,
  moss: LIVING_MOSS,
  furrow: [0.1, 1.65],
  weathers: [-0.15, 0.55],
  open: [0.25, 1],
  young: 0.3,
  lichen: { paint: [0.27, 0.3, 0.22], from: [0.2, 0.42], share: 0.6, shuns: 0.9 },
  rim: { light: [1, 0.74, 0.42], strength: 0.9, sharpness: 3 },
} as const;

const { patches, clumps, furrow, weathers, open, moss, lichen, rim } = LIVING_WOOD;
const [COMES, FULL] = moss.comes;

const LIVING_WGSL = `${BARK_HABITS_WGSL}
struct WoodPaint {
  deep: vec3f,
  lit: vec3f,
  grey: vec3f,
  moss: vec3f,
  mossy: f32,
  habit: u32,
}

struct Stance {
  n: vec3f,
  across: vec3f,
  down: vec3f,
  facesUp: f32,
  metresUp: f32,
  size: f32,
  damp: f32,
  shaded: f32,
  age: f32,
}

struct LivingWood {
  paint: vec3f,
  normal: vec3f,
  crest: f32,
  open: f32,
  moss: f32,
}

@diagnostic(off, derivative_uniformity)
fn limbSpot(grown: vec3f, size: f32) -> Spot {
  return Spot(grown / size, dpdx(grown) / size, dpdy(grown) / size);
}

fn livingWood(spot: Spot, colours: WoodPaint, stance: Stance) -> LivingWood {
  let broad = gritOn(spot, ${f(patches.perMetre)}).w;
  let clump = gritOn(spot, ${f(clumps.perMetre)}).w;
  let held = mossHolds(MossStand(colours.mossy, stance.facesUp, stance.metresUp, stance.damp, stance.shaded), broad, clump);
  let isMossy = held > ${f(COMES - moss.nears - 0.3 * moss.ragged - 0.5 * moss.hollowsFirst)};
  var mossed = Grown(vec3f(1.0), vec2f(0.0));
  if (isMossy) {
    mossed = mossGrown(scaledSpot(spot, vec3f(stance.size)), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)));
  }
  if (isMossy && held + ${f(moss.ragged)} * (mossed.tone.g - 1.0) >= ${f(FULL)}) {
    let whole = mossCover(mossed, colours.moss, held, broad, clump, stance.facesUp);
    return LivingWood(whole.paint, tippedBy(whole.climbs, stance.n, stance.across, stance.down), 1.0, 1.0, 1.0);
  }
  let habit = BARK_HABITS[colours.habit];
  let furrowed = mix(${f(LIVING_WOOD.young)}, 1.0, stance.age) * habit.z;
  let bark = barkGrown(scaledSpot(spot, habit.xxy), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)));
  let crest = mix(0.8, smoothstep(${furrow.map(f).join(', ')}, bark.tone.g), furrowed);
  let weathered = mix(colours.lit, colours.grey, smoothstep(${weathers.map(f).join(', ')}, broad));
  let crusted = ${f(lichen.share)} * smoothstep(${lichen.from.map(f).join(', ')}, clump * (1.0 - 0.4 * max(stance.damp, 0.0)) + 0.12 * (bark.tone.g - 1.0)) * stance.age * (1.0 - ${f(lichen.shuns)} * stance.shaded) * crest;
  let tone = mix(vec3f(1.0), bark.tone / max(bark.tone.g, 0.05), furrowed);
  var paint = mix(mix(colours.deep, weathered, crest) * tone, ${vec3(lichen.paint)} * (0.5 + 0.5 * bark.tone.g), crusted);
  var climbs = bark.climbs * furrowed * stance.size;
  var share = 0.0;
  if (isMossy) {
    let cover = mossCover(mossed, colours.moss, held + ${f(moss.hollowsFirst)} * (1.0 - crest), broad, clump, stance.facesUp);
    share = cover.share;
    paint = mix(paint * (1.0 - ${f(moss.shades)} * cover.beside), cover.paint, share);
    climbs = mix(climbs, climbs * 0.35 + cover.climbs, share);
  }
  return LivingWood(paint, tippedBy(climbs, stance.n, stance.across, stance.down), crest, mix(mix(${open.map(f).join(', ')}, crest), 1.0, share), share);
}

fn barkRim(wood: LivingWood, toEye: vec3f, sun: vec3f) -> vec3f {
  let edge = pow(max(1.0 - abs(dot(wood.normal, toEye)), 0.0), ${f(rim.sharpness)});
  return ${vec3(rim.light)} * edge * wood.crest * (1.0 - wood.moss) * max(dot(wood.normal, sun), 0.0) * ${f(rim.strength)};
}
`;

export const livingWoodWgsl = (kit: MaterialKit = {}): string => `${materialKitWgsl(kit)}${GROWN_WGSL}${layeredWgsl('barkGrown', BARK_GRAMMAR)}${LIVING_MOSS_WGSL}${LIVING_WGSL}`;
