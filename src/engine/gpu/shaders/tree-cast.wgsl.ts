import { TREE_PLACEMENT_WGSL } from './forest.wgsl.ts';
import { TREE_SHADE, TREE_SHADE_LENS } from './tree-shade.wgsl.ts';

export const TREE_CAST_WGSL = `
${TREE_SHADE_LENS.wgsl}
${TREE_PLACEMENT_WGSL}
@group(0) @binding(0) var<uniform> lens: TreeShadeLens;
@group(0) @binding(1) var<storage, read> trees: array<TreeInstance>;
override REACH: f32 = 1.0;

@vertex
fn castVertex(in: TreeIn, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let tree = trees[index];
  let away = tree.foot.xyz + treeScaled(tree, in.root + in.offset.xyz * OFFSET_SPAN) - lens.middle.xyz;
  return vec4f(dot(away, lens.right.xyz) / REACH, dot(away, lens.over.xyz) / REACH, 0.5 + dot(away, lens.sun.xyz) / ${(2 * TREE_SHADE.deep).toFixed(1)}, 1.0);
}
`;
