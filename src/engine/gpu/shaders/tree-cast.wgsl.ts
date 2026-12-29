import { TREE_PLACEMENT_WGSL } from './forest.wgsl.ts';
import { SUN_CAST_WGSL } from './sun-cast.wgsl.ts';

export const TREE_CAST_WGSL = `
${SUN_CAST_WGSL}
${TREE_PLACEMENT_WGSL}
@group(0) @binding(1) var<storage, read> trees: array<TreeInstance>;

@vertex
fn castVertex(in: TreeIn, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let tree = trees[index];
  return seenBySun(treeStands(tree, in.root) + treeScaled(tree, in.offset.xyz * OFFSET_SPAN));
}
`;
