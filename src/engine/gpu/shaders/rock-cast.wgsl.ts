import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { TREE_SHADE, TREE_SHADE_LENS } from './tree-shade.wgsl.ts';

export const ROCK_CAST_WGSL = `
${TREE_SHADE_LENS.wgsl}
${ROCK_PLACEMENT_WGSL}
@group(0) @binding(0) var<uniform> lens: TreeShadeLens;
@group(0) @binding(1) var<storage, read> rocks: array<RockInstance>;
override REACH: f32 = 1.0;

@vertex
fn castVertex(@location(0) at: vec3f, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let rock = rocks[index];
  let away = rock.foot.xyz + rockTurned(rock, at * rock.foot.w) - lens.middle.xyz;
  return vec4f(dot(away, lens.right.xyz) / REACH, dot(away, lens.over.xyz) / REACH, 0.5 + dot(away, lens.sun.xyz) / ${(2 * TREE_SHADE.deep).toFixed(1)}, 1.0);
}
`;
