/** @central The shade of the meadow trees: two pictures of their depth seen from the sun, a sharp one around the being and a wide one for the wood beyond. They hold only trees at rest, so they may be stored, and are drawn again only when the sun has turned or the being has moved. `unseen` says how far a shadow may move before that, and `rests` how many pictures each waits at least, which is the most they can ever cost. Leaves stir, so their shade does too; the shade on built stone (`stoneShade`) stands still, and is asked for as far off the face as the picture is coarse, so that no face shades itself however low the sun stands. TREE_SHADE holds their size and reach. */
import type { PlanetRecipe } from '../../world/planet-recipe.ts';
import { defineStruct } from '../struct-layout.ts';

export const TREE_SHADE = {
  pixels: 2048,
  reaches: [34, 170],
  deep: 260,
  unseen: { pixels: 1, shareOfEdge: 0.125, tall: 12, leastDegrees: 0.002, mostDegrees: 2 },
  rests: [2, 6],
  gathersAgain: { metres: 2, redraws: 12 },
  beingMoves: [6, 24],
  jumps: 34,
  plotsWait: 30,
  castsMiddleWithin: 24,
  castsFrom: 20,
  looksFrom: 30,
  sunAtLeast: -0.02,
  bias: 0.14,
  blurTexels: 1.6,
  stirs: 0.05,
  stirSeconds: 3.1,
  handsOver: 0.86,
  darkest: 0.05,
  crowns: { spread: 5.5, closes: [0.15, 0.85], sunFrom: [0, 0.16], within: [100, 150] },
} as const;

export const TREE_SHADE_LENS = defineStruct('TreeShadeLens', [
  { name: 'middle', type: 'vec4f' },
  { name: 'right', type: 'vec4f' },
  { name: 'over', type: 'vec4f' },
  { name: 'sun', type: 'vec4f' },
]);

export const TREE_SHADE_LENSES = defineStruct('TreeShadeLens', [
  { name: 'middle', type: 'vec4f' },
  { name: 'right', type: 'vec4f' },
  { name: 'over', type: 'vec4f' },
  { name: 'sun', type: 'vec4f' },
  { name: 'wideMiddle', type: 'vec4f' },
  { name: 'wideRight', type: 'vec4f' },
  { name: 'wideOver', type: 'vec4f' },
  { name: 'wideSun', type: 'vec4f' },
]);

const f = (value: number): string => value.toFixed(4);
const [CLOSE, WIDE] = TREE_SHADE.reaches;

export const stoneClears = (reach: number): number => ((2 * reach) / TREE_SHADE.pixels) * (TREE_SHADE.blurTexels * Math.hypot(1, 0.4) + Math.SQRT1_2);
const STONE_CLEARS = TREE_SHADE.reaches.map(stoneClears) as [number, number];

export const skyLeftWgsl = ({ skyUnderCrowns }: PlanetRecipe, at: string): string => (skyUnderCrowns === undefined ? '' : ` * skyUnderCrowns(${at}, ${f(skyUnderCrowns)})`);

export const TREE_SHADE_WGSL = `
fn treeShadeTap(flat: vec2f, depth: f32, layer: i32, reach: f32, wide: f32) -> f32 {
  let uv = flat / reach * vec2f(0.5, -0.5) + 0.5;
  let blur = max(${f(TREE_SHADE.blurTexels / TREE_SHADE.pixels)}, wide / (2.0 * reach));
  var lit = textureSampleCompareLevel(treeShadeMap, treeShadeSampler, uv, layer, depth) * 2.0;
  lit += textureSampleCompareLevel(treeShadeMap, treeShadeSampler, uv + vec2f(blur, blur * 0.4), layer, depth);
  lit += textureSampleCompareLevel(treeShadeMap, treeShadeSampler, uv + vec2f(-blur * 0.4, blur), layer, depth);
  lit += textureSampleCompareLevel(treeShadeMap, treeShadeSampler, uv + vec2f(-blur, -blur * 0.4), layer, depth);
  lit += textureSampleCompareLevel(treeShadeMap, treeShadeSampler, uv + vec2f(blur * 0.4, -blur), layer, depth);
  return lit / 6.0;
}

struct SunLensSpot {
  flat: vec2f,
  uv: vec2f,
  depth: f32,
  edge: f32,
}

fn sunLensSpot(p: vec3f) -> SunLensSpot {
  let away = p - treeShadeLens.wideMiddle.xyz;
  let flat = vec2f(dot(away, treeShadeLens.wideRight.xyz), dot(away, treeShadeLens.wideOver.xyz));
  return SunLensSpot(flat, flat / ${f(WIDE)} * vec2f(0.5, -0.5) + 0.5, 0.5 + (dot(away, treeShadeLens.wideSun.xyz) + ${f(TREE_SHADE.bias)}) / ${f(2 * TREE_SHADE.deep)}, max(abs(flat.x), abs(flat.y)));
}

fn treeShadeMoved(p: vec3f, wide: f32, stir: vec2f) -> f32 {
  let away = p - treeShadeLens.middle.xyz;
  let flat = vec2f(dot(away, treeShadeLens.right.xyz), dot(away, treeShadeLens.over.xyz)) + stir;
  let edge = max(abs(flat.x), abs(flat.y));
  let spot = sunLensSpot(p);
  if (treeShadeLens.middle.w == 0.0 || (edge >= ${f(CLOSE)} && spot.edge >= ${f(WIDE)})) {
    return 1.0;
  }
  let depth = 0.5 + (dot(away, treeShadeLens.sun.xyz) + ${f(TREE_SHADE.bias)}) / ${f(2 * TREE_SHADE.deep)};
  let toWide = smoothstep(${f(CLOSE * TREE_SHADE.handsOver)}, ${f(CLOSE)}, edge);
  var lit = 0.0;
  if (toWide < 1.0) {
    lit += (1.0 - toWide) * treeShadeTap(flat, depth, 0, ${f(CLOSE)}, wide);
  }
  if (toWide > 0.0) {
    lit += toWide * mix(treeShadeTap(spot.flat + stir, spot.depth, 1, ${f(WIDE)}, wide), 1.0, smoothstep(${f(WIDE * TREE_SHADE.handsOver)}, ${f(WIDE)}, spot.edge));
  }
  return mix(${f(TREE_SHADE.darkest)}, 1.0, lit);
}

fn treeShadeWithin(p: vec3f, wide: f32) -> f32 {
  let beat = frame.camera.w * ${f((2 * Math.PI) / TREE_SHADE.stirSeconds)} + dot(p, vec3f(0.6, 0.8, 0.5));
  return treeShadeMoved(p, wide, ${f(TREE_SHADE.stirs)} * vec2f(sin(beat), cos(beat * 0.8)));
}

fn stoneShade(p: vec3f, face: vec3f) -> f32 {
  let away = p - treeShadeLens.middle.xyz;
  let edge = max(abs(dot(away, treeShadeLens.right.xyz)), abs(dot(away, treeShadeLens.over.xyz)));
  let clear = mix(${f(STONE_CLEARS[0])}, ${f(STONE_CLEARS[1])}, smoothstep(${f(CLOSE * 0.6)}, ${f(CLOSE * TREE_SHADE.handsOver)}, edge));
  return treeShadeMoved(p + face * clear, 0.0, vec2f(0.0));
}

fn treeShade(p: vec3f) -> f32 {
  return treeShadeWithin(p, 0.0);
}

fn openAround(p: vec3f, spread: f32) -> f32 {
  let right = treeShadeLens.right.xyz * spread;
  let over = treeShadeLens.over.xyz * spread;
  return 0.25 * (treeShade(p + right) + treeShade(p - right) + treeShade(p + over) + treeShade(p - over));
}

fn sunPierces(p: vec3f) -> f32 {
  let spot = sunLensSpot(p);
  if (treeShadeLens.middle.w == 0.0 || spot.edge >= ${f(WIDE)}) {
    return 1.0;
  }
  return textureSampleCompareLevel(treeShadeMap, treeShadeSampler, spot.uv, 1, spot.depth);
}

fn crownsOver(p: vec3f) -> f32 {
  let spot = sunLensSpot(p);
  let high = dot(normalize(p), treeShadeLens.wideSun.xyz);
  let counts = smoothstep(${TREE_SHADE.crowns.sunFrom.map(f).join(', ')}, high) * (1.0 - smoothstep(${TREE_SHADE.crowns.within.map(f).join(', ')}, spot.edge));
  if (treeShadeLens.middle.w == 0.0 || counts <= 0.0) {
    return 0.0;
  }
  let apart = ${f(TREE_SHADE.crowns.spread / (2 * WIDE))};
  var open = textureSampleCompareLevel(treeShadeMap, treeShadeSampler, spot.uv + vec2f(apart, apart * 0.4), 1, spot.depth);
  open += textureSampleCompareLevel(treeShadeMap, treeShadeSampler, spot.uv + vec2f(-apart * 0.4, apart), 1, spot.depth);
  open += textureSampleCompareLevel(treeShadeMap, treeShadeSampler, spot.uv + vec2f(-apart, -apart * 0.4), 1, spot.depth);
  open += textureSampleCompareLevel(treeShadeMap, treeShadeSampler, spot.uv + vec2f(apart * 0.4, -apart), 1, spot.depth);
  open += textureSampleCompareLevel(treeShadeMap, treeShadeSampler, spot.uv, 1, spot.depth);
  return counts * smoothstep(${TREE_SHADE.crowns.closes.map(f).join(', ')}, 1.0 - open / 5.0);
}

fn skyUnderCrowns(p: vec3f, least: f32) -> f32 {
  return mix(1.0, least, crownsOver(p));
}
`;
