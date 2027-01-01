/** @central The skin of every leaf of every tree, laid from the tissue of materials/. Whoever draws a leaf says only where a spot lies on it as shares, aside from the midrib (-1 to 1) and along from its foot (0 to 1), and how those shares and the world move over one pixel. How long and how wide the leaf is follows from that, so no mesh has to store it; the size is rounded to steps, or the cells, which belong to the metre, would swim. Each is called with the age of the leaf (leaf-age.wgsl.ts), 0 for one that never grows old, and `wornPaint` lays its tissue and its age over its colour. A leaf of a few pixels costs one comparison. LIVING_LEAF_WGSL goes beside living wood, LONE_LEAF_WGSL where no wood is drawn, with `livingStem` and `livingHead`, a head of seeds, for the rest of a soft plant. */
import { f } from '../../math/wgsl-values.ts';
import { LEAF_AGE_WGSL } from './leaf-age.wgsl.ts';
import { HEART_TISSUE } from './materials/heart.ts';
import { LEAF_TISSUE } from './materials/leaf.ts';
import { NEEDLE_TISSUE } from './materials/needle.ts';
import { PETAL_TISSUE } from './materials/petal.ts';
import { STEM_TISSUE } from './materials/stem.ts';
import { type Tissue, TISSUE_SHAPES_WGSL, TISSUE_WGSL, tissueWgsl } from './tissue.wgsl.ts';

export const LIVING_LEAF = { goneAt: 0.3, steps: 3, metres: [0.004, 6] } as const;

const { goneAt, steps, metres } = LIVING_LEAF;

const LEAF_WGSL = `
struct LeafPlace {
  share: vec2f,
  shareAcross: vec2f,
  shareDown: vec2f,
  across: vec3f,
  down: vec3f,
  n: vec3f,
  chance: f32,
}

struct LivingLeaf {
  tone: vec3f,
  normal: vec3f,
  aged: AgedLeaf,
}

fn wornPaint(leaf: LivingLeaf, paint: vec3f) -> vec3f {
  return witheredPaint(paint * leaf.tone, leaf.aged);
}

@diagnostic(off, derivative_uniformity)
fn leafPlaceOf(share: vec2f, world: vec3f, n: vec3f, chance: f32) -> LeafPlace {
  return LeafPlace(share, dpdx(share), dpdy(share), dpdx(world), dpdy(world), n, chance);
}

fn steppedMetres(metres: f32) -> f32 {
  return exp2(round(log2(clamp(metres, ${metres.map(f).join(', ')})) * ${f(steps)}) / ${f(steps)});
}

fn leafSheet(place: LeafPlace) -> Sheet {
  let area = place.shareAcross.x * place.shareDown.y - place.shareDown.x * place.shareAcross.y;
  let turns = 1.0 / select(area, 1e-12, abs(area) < 1e-12);
  let half = steppedMetres(length(place.across * place.shareDown.y - place.down * place.shareAcross.y) * abs(turns));
  let long = steppedMetres(length(place.down * place.shareAcross.x - place.across * place.shareDown.x) * abs(turns));
  let size = vec2f(half, long);
  return Sheet(place.share * size, place.shareAcross * size, place.shareDown * size, long, 2.0 * half, place.chance, 1.0);
}

fn isBareLeaf(place: LeafPlace) -> bool {
  return max(length(place.shareAcross), length(place.shareDown)) > ${f(goneAt)};
}
`;

const wornWgsl = (name: string, tissue: Tissue): string => `
${tissueWgsl(`${name}Tissue`, tissue)}
fn ${name}(place: LeafPlace, age: f32) -> LivingLeaf {
  if (isBareLeaf(place)) {
    return LivingLeaf(vec3f(1.0), place.n, agedAfar(age));
  }
  let sheet = leafSheet(place);
  let aged = agedLeaf(sheet, age);
  let grown = ${name}Tissue(sheet);
  return LivingLeaf(grown.tone, tippedBy(grown.climbs, place.n, place.across, place.down), aged);
}
`;

const SKINS_WGSL = `${LEAF_AGE_WGSL}${LEAF_WGSL}${wornWgsl('livingLeaf', LEAF_TISSUE)}${wornWgsl('livingNeedle', NEEDLE_TISSUE)}${wornWgsl('livingPetal', PETAL_TISSUE)}`;
export const LIVING_LEAF_WGSL = `${TISSUE_SHAPES_WGSL}${SKINS_WGSL}`;
export const LONE_LEAF_WGSL = `${TISSUE_WGSL}${SKINS_WGSL}${wornWgsl('livingStem', STEM_TISSUE)}${wornWgsl('livingHead', HEART_TISSUE)}`;
