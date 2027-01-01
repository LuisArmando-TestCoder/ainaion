/** @central How wet the ground is beside any water, the one answer for the whole engine: `dampAt` gives 0 on dry ground and 1 where it is soaked, for a way `up` from the middle of the planet and a height over its sea. Rivers and lakes are asked through the planet's own `cover.shore`, in metres from the edge and below 0 in the water, so whoever moves that edge moves the damp with it; the sea is asked by height, as earth draws water up. A planet without either stays dry. */
import type { Vec3 } from '../math/vec3.ts';
import { f } from '../math/wgsl-values.ts';
import { smoothstep } from './noise.ts';
import type { GroundCover } from './planet-recipe.ts';

export const DAMP_GROUND = { river: { soaked: 0.4, dry: 5.5 }, sea: { soaked: 0.25, dry: 1.6 } } as const;

const W = DAMP_GROUND;

export const dampAt = ({ shore }: Pick<GroundCover, 'shore'>, up: Vec3, overSea: number, seed: number): number => {
  const bySea = 1 - smoothstep(W.sea.soaked, W.sea.dry, overSea);
  return shore ? Math.max(bySea, 1 - smoothstep(W.river.soaked, W.river.dry, shore.measure(up, seed))) : bySea;
};

export const watersideWgsl = ({ shore }: Pick<GroundCover, 'shore'>): string => `
fn dampAt(up: vec3f, overSea: f32) -> f32 {
  let bySea = 1.0 - smoothstep(${f(W.sea.soaked)}, ${f(W.sea.dry)}, overSea);
  ${shore ? `return max(bySea, 1.0 - smoothstep(${f(W.river.soaked)}, ${f(W.river.dry)}, ${shore.called}(up)));` : 'return bySea;'}
}
`;
