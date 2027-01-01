/** @central How wet the ground is beside any water, the one answer for the whole engine: `dampAt` gives 0 on dry ground and 1 where it is soaked, for a way `up` from the middle of the planet and a height over its sea. Rivers and lakes are asked through the planet's own `cover.shore`, in metres from the edge and below 0 in the water, so whoever moves that edge moves the damp with it; the sea is asked by height, as earth draws water up. A planet without either stays dry. */
import { f } from '../math/wgsl-values.ts';
import type { GroundCover } from './planet-recipe.ts';

export const DAMP_GROUND = { river: { soaked: 0.4, dry: 5.5 }, sea: { soaked: 0.25, dry: 1.6 } } as const;

const W = DAMP_GROUND;

export const watersideWgsl = ({ shore }: Pick<GroundCover, 'shore'>): string => `
fn dampAt(up: vec3f, overSea: f32) -> f32 {
  let bySea = 1.0 - smoothstep(${f(W.sea.soaked)}, ${f(W.sea.dry)}, overSea);
  ${shore ? `return max(bySea, 1.0 - smoothstep(${f(W.river.soaked)}, ${f(W.river.dry)}, ${shore.called}(up)));` : 'return bySea;'}
}
`;
