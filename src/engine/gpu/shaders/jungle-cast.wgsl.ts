/** @central The jungle as the sun sees it: every plant stands where its picture stands it, and only its depth is kept, in the same shade pictures the trees of the first planet are cast into. */
import { JUNGLE_STANDS_WGSL } from './jungle-stands.wgsl.ts';
import { ROOTS_FRAME, ROOTS_WORLD_WGSL } from './roots.wgsl.ts';
import { TREE_SHADE, TREE_SHADE_LENS } from './tree-shade.wgsl.ts';
import { f } from './wgsl-values.ts';

export const JUNGLE_CAST_WGSL = `
${TREE_SHADE_LENS.wgsl}
${ROOTS_FRAME.wgsl}
@group(0) @binding(0) var<uniform> lens: TreeShadeLens;
@group(0) @binding(1) var<uniform> roots: RootsFrame;
${ROOTS_WORLD_WGSL}
${JUNGLE_STANDS_WGSL}
override REACH: f32 = 1.0;

@vertex
fn castVertex(in: PlantIn) -> @builtin(position) vec4f {
  let stands = standsAt(in, in.own.x);
  let away = rootsWorld(in.place.xyz + stands.spun + vec3f(0.0, stands.sunk, 0.0)) - lens.middle.xyz;
  return vec4f(dot(away, lens.right.xyz) / REACH, dot(away, lens.over.xyz) / REACH, 0.5 + dot(away, lens.sun.xyz) / ${f(2 * TREE_SHADE.deep)}, 1.0);
}
`;
