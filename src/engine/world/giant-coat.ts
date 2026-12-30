/** @central The coat of a giant: how thick the down on its hide stands. It covers nearly all of the body and only changes in length, softly, so no patch is left bald. One formula over the body at rest is read by the picture, which grows the down there, and by climbing, where thick down is easier to hold than thin; so what looks like a hold is one. Places are in giant heights. */
import { smoothstep } from '../math/smoothstep.ts';
import type { Vec3 } from '../math/vec3.ts';
import { f } from '../math/wgsl-values.ts';
import { gradientNoise3 } from './noise.ts';

export const GIANT_COAT = { patches: [27, 17, 27], thickens: [-0.6, -0.1], seed: 177 } as const;

const { patches: PATCHES, thickens: THICKENS, seed: SEED } = GIANT_COAT;

export const giantCoatAt = ([x, y, z]: Vec3): number => smoothstep(THICKENS[0], THICKENS[1], gradientNoise3(x * PATCHES[0], y * PATCHES[1], z * PATCHES[2], SEED));

export const GIANT_COAT_WGSL = `
fn coatAt(place: vec3f) -> f32 {
  return smoothstep(${f(THICKENS[0])}, ${f(THICKENS[1])}, gradientNoise3(place * vec3f(${PATCHES.map(f).join(', ')}), ${SEED}u));
}
`;
