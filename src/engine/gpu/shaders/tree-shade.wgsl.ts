/** @central The shade of the meadow trees: two pictures of their depth seen from the sun, a sharp one around the being and a wide one for the wood beyond. They hold only trees at rest, so they may be stored, and are drawn again only when the sun has turned or the being has moved. TREE_SHADE holds their size and reach. */
import { defineStruct } from '../struct-layout.ts';

export const TREE_SHADE = {
  pixels: 2048,
  reaches: [34, 170],
  deep: 260,
  sunTurnsDegrees: 0.25,
  beingMoves: 6,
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
} as const;

export const TREE_SHADE_LENS = defineStruct('TreeShadeLens', [
  { name: 'middle', type: 'vec4f' },
  { name: 'right', type: 'vec4f' },
  { name: 'over', type: 'vec4f' },
  { name: 'sun', type: 'vec4f' },
]);

const f = (value: number): string => value.toFixed(4);
const [CLOSE, WIDE] = TREE_SHADE.reaches;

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

fn treeShadeWithin(p: vec3f, wide: f32) -> f32 {
  let away = p - treeShadeLens.middle.xyz;
  let beat = frame.camera.w * ${f((2 * Math.PI) / TREE_SHADE.stirSeconds)} + dot(p, vec3f(0.6, 0.8, 0.5));
  let flat = vec2f(dot(away, treeShadeLens.right.xyz), dot(away, treeShadeLens.over.xyz)) + ${f(TREE_SHADE.stirs)} * vec2f(sin(beat), cos(beat * 0.8));
  let edge = max(abs(flat.x), abs(flat.y));
  if (treeShadeLens.middle.w == 0.0 || edge >= ${f(WIDE)}) {
    return 1.0;
  }
  let depth = 0.5 + (dot(away, treeShadeLens.sun.xyz) + ${f(TREE_SHADE.bias)}) / ${f(2 * TREE_SHADE.deep)};
  let toWide = smoothstep(${f(CLOSE * TREE_SHADE.handsOver)}, ${f(CLOSE)}, edge);
  var lit = 0.0;
  if (toWide < 1.0) {
    lit += (1.0 - toWide) * treeShadeTap(flat, depth, 0, ${f(CLOSE)}, wide);
  }
  if (toWide > 0.0) {
    lit += toWide * mix(treeShadeTap(flat, depth, 1, ${f(WIDE)}, wide), 1.0, smoothstep(${f(WIDE * TREE_SHADE.handsOver)}, ${f(WIDE)}, edge));
  }
  return mix(${f(TREE_SHADE.darkest)}, 1.0, lit);
}

fn treeShade(p: vec3f) -> f32 {
  return treeShadeWithin(p, 0.0);
}

fn openAround(p: vec3f, spread: f32) -> f32 {
  let right = treeShadeLens.right.xyz * spread;
  let over = treeShadeLens.over.xyz * spread;
  return 0.25 * (treeShade(p + right) + treeShade(p - right) + treeShade(p + over) + treeShade(p - over));
}
`;
