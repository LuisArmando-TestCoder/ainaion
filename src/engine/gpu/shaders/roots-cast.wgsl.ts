/** @central Whatever stands in the frame of the roots as the sun sees it: `castAt` puts a spot into the shade pictures, where only its depth is kept. The jungle and the stone of the rift cast through it, into the same pictures the trees of the first planet are cast into. */
import { ROOTS_FRAME, ROOTS_WORLD_WGSL } from './roots.wgsl.ts';
import { TREE_SHADE, TREE_SHADE_LENS } from './tree-shade.wgsl.ts';
import { f } from './wgsl-values.ts';

export const ROOTS_CAST_WGSL = `
${TREE_SHADE_LENS.wgsl}
${ROOTS_FRAME.wgsl}
@group(0) @binding(0) var<uniform> lens: TreeShadeLens;
@group(0) @binding(1) var<uniform> roots: RootsFrame;
${ROOTS_WORLD_WGSL}
override REACH: f32 = 1.0;

fn castAt(local: vec3f) -> vec4f {
  let away = rootsWorld(local) - lens.middle.xyz;
  return vec4f(dot(away, lens.right.xyz) / REACH, dot(away, lens.over.xyz) / REACH, 0.5 + dot(away, lens.sun.xyz) / ${f(2 * TREE_SHADE.deep)}, 1.0);
}
`;

export const STONE_CAST_WGSL = `
${ROOTS_CAST_WGSL}
@vertex
fn castVertex(@location(0) at: vec3f) -> @builtin(position) vec4f {
  return castAt(at);
}
`;
