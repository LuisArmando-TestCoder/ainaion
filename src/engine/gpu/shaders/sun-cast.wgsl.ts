/** @central The world as the sun sees it: `seenBySun` puts a spot of the world into the shade pictures, where only its depth is kept. Every wood, rock, bridge and stone casts through it, so all shade falls on the ground from one picture. */
import { TREE_SHADE, TREE_SHADE_LENS } from './tree-shade.wgsl.ts';
import { f } from './wgsl-values.ts';

export const SUN_CAST_WGSL = `
${TREE_SHADE_LENS.wgsl}
@group(0) @binding(0) var<uniform> lens: TreeShadeLens;
override REACH: f32 = 1.0;

fn seenBySun(world: vec3f) -> vec4f {
  let away = world - lens.middle.xyz;
  return vec4f(dot(away, lens.right.xyz) / REACH, dot(away, lens.over.xyz) / REACH, 0.5 + dot(away, lens.sun.xyz) / ${f(2 * TREE_SHADE.deep)}, 1.0);
}
`;
