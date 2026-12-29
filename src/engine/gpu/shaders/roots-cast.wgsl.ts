/** @central Whatever stands in the frame of the roots as the sun sees it: `castAt` puts a spot into the shade pictures, where only its depth is kept. The jungle and the stone of the rift cast through it, into the same pictures the trees of the first planet are cast into. */
import { ROOTS_FRAME, ROOTS_WORLD_WGSL } from './roots.wgsl.ts';
import { SUN_CAST_WGSL } from './sun-cast.wgsl.ts';

export const ROOTS_CAST_WGSL = `
${SUN_CAST_WGSL}
${ROOTS_FRAME.wgsl}
@group(0) @binding(1) var<uniform> roots: RootsFrame;
${ROOTS_WORLD_WGSL}

fn castAt(local: vec3f) -> vec4f {
  return seenBySun(rootsWorld(local));
}
`;

export const STONE_CAST_WGSL = `
${ROOTS_CAST_WGSL}
@vertex
fn castVertex(@location(0) at: vec3f) -> @builtin(position) vec4f {
  return castAt(at);
}
`;
