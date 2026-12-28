/** @central The jungle as the sun sees it: every plant stands where its picture stands it. */
import { JUNGLE_STANDS_WGSL } from './jungle-stands.wgsl.ts';
import { ROOTS_CAST_WGSL } from './roots-cast.wgsl.ts';

export const JUNGLE_CAST_WGSL = `
${ROOTS_CAST_WGSL}
${JUNGLE_STANDS_WGSL}
@vertex
fn castVertex(in: PlantIn) -> @builtin(position) vec4f {
  let stands = standsAt(in, in.own.x);
  return castAt(in.place.xyz + stands.spun + vec3f(0.0, stands.sunk, 0.0));
}
`;
