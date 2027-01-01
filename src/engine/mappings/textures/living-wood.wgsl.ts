/** @central The skin of every living tree: bark (materials/bark.ts) and the moss that settles on it (materials/moss.ts). Whoever draws a tree calls `livingWood` and nothing else, so a tree that is added later wears both from its first day; the lint refuses a bark of its own. It knows no mesh and no planet. It asks for a place in the frame of the limb (x and y from its heart, z along it), divided by `size` so that a giant has larger plates, for the colours of the tree, and for how the spot stands: its normal, how the world moves over one pixel, how much it faces up and how high it is over the foot. `limbSpot` measures that place and may be called after a branch on the matter of a triangle, since the four pixels that are measured together belong to one triangle. Moss comes where the spot faces up, near the foot and in broad patches; it fills the cuts of the bark before it climbs the plates, breaks into cushions at its rim and darkens the bark beside it. From far away one look at the grit is left, which holds the patches and their mean colours. */
import { f, vec3 } from '../../math/wgsl-values.ts';
import { GROWN_WGSL, layeredWgsl, type MaterialKit, materialKitWgsl } from './material-grammar.wgsl.ts';
import { BARK_GRAMMAR } from './materials/bark.ts';
import { MOSS_GRAMMAR } from './materials/moss.ts';

export const LIVING_WOOD = {
  patches: { perMetre: 0.16, sway: 0.6 },
  furrow: [0.1, 1.65],
  weathers: [-0.15, 0.55],
  open: [0.25, 1],
  moss: { byMossy: 0.72, settles: 0.34, atFoot: 0.27, risesMetres: 1.6, hollowsFirst: 0.22, ragged: 0.2, comes: [0.34, 0.44], nears: 0.2, shades: 0.45, sunlit: [1.2, 1.12, 0.85] },
  rim: { light: [1, 0.74, 0.42], strength: 0.9, sharpness: 3 },
} as const;

const { patches, furrow, weathers, open, moss, rim } = LIVING_WOOD;
const [COMES, FULL] = moss.comes;

const LIVING_WGSL = `
struct WoodPaint {
  deep: vec3f,
  lit: vec3f,
  grey: vec3f,
  moss: vec3f,
  mossy: f32,
}

struct Stance {
  n: vec3f,
  across: vec3f,
  down: vec3f,
  facesUp: f32,
  metresUp: f32,
  size: f32,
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
  let unthreaded = Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0));
  let broad = gritOn(spot, ${f(patches.perMetre)}).w;
  let bark = barkGrown(spot, unthreaded);
  let crest = smoothstep(${furrow.map(f).join(', ')}, bark.tone.g);
  let weathered = mix(colours.lit, colours.grey, smoothstep(${weathers.map(f).join(', ')}, broad));
  var paint = mix(colours.deep, weathered, crest) * bark.tone / max(bark.tone.g, 0.05);
  var climbs = bark.climbs;
  var share = 0.0;
  let held = colours.mossy * ${f(moss.byMossy)} + ${f(moss.settles)} * stance.facesUp + ${f(moss.atFoot)} * exp(-max(stance.metresUp, 0.0) * ${f(1 / moss.risesMetres)}) + ${f(patches.sway)} * broad + ${f(moss.hollowsFirst)} * (1.0 - crest);
  if (held > ${f(COMES - moss.nears)}) {
    let grown = mossGrown(spot, unthreaded);
    let edge = held + ${f(moss.ragged)} * (grown.tone.g - 1.0);
    share = smoothstep(${f(COMES)}, ${f(FULL)}, edge);
    let beside = smoothstep(${f(COMES - moss.nears)}, ${f(COMES)}, edge) * (1.0 - share);
    let cushion = colours.moss * grown.tone * mix(vec3f(1.0), ${vec3(moss.sunlit)}, clamp(stance.facesUp, 0.0, 1.0));
    paint = mix(paint * (1.0 - ${f(moss.shades)} * beside), cushion, share);
    climbs = mix(climbs, grown.climbs, share);
  }
  return LivingWood(paint, tippedBy(climbs * stance.size, stance.n, stance.across, stance.down), crest, mix(mix(${open.map(f).join(', ')}, crest), 1.0, share), share);
}

fn barkRim(wood: LivingWood, toEye: vec3f, sun: vec3f) -> vec3f {
  let edge = pow(max(1.0 - abs(dot(wood.normal, toEye)), 0.0), ${f(rim.sharpness)});
  return ${vec3(rim.light)} * edge * wood.crest * (1.0 - wood.moss) * max(dot(wood.normal, sun), 0.0) * ${f(rim.strength)};
}
`;

export const livingWoodWgsl = (kit: MaterialKit = {}): string => `${materialKitWgsl(kit)}${GROWN_WGSL}${layeredWgsl('barkGrown', BARK_GRAMMAR)}${layeredWgsl('mossGrown', MOSS_GRAMMAR)}${LIVING_WGSL}`;
