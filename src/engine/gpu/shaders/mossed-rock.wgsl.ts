/** @central Bare rock where falling water keeps it wet: dark in its seams, and under cushions of moss that gather in patches and hold on even where the rock is steep. A planet names the places in its `cover.mossed`; one that names none paints its rock as before. */
import { type GroundCover, mostOfWgsl } from '../../world/planet-recipe.ts';
import { f, vec3 } from './wgsl-values.ts';

export const MOSSED_ROCK = { moss: [0.135, 0.15, 0.02], young: [0.2, 0.19, 0.03], wets: 0.5, metres: [1.6, 0.42], holds: [-0.42, 0.02], seams: 0.35 } as const;

const M = MOSSED_ROCK;

export const mossedRockWgsl = ({ mossed = [] }: GroundCover): string => (mossed.length === 0 ? '' : `
  if (rock > 0.01) {
    let wetted = ${mostOfWgsl(mossed, 'up')};
    if (wetted > 0.0) {
      let cushions = gradientNoise3(p / ${f(M.metres[0])}, SEED + 541u) + 0.6 * gradientNoise3(p / ${f(M.metres[1])}, SEED + 542u);
      let holds = smoothstep(${M.holds.map(f).join(', ')}, cushions + ${f(M.seams)} * (wetted - 0.5));
      let moss = mix(${vec3(M.moss)}, ${vec3(M.young)}, smoothstep(-0.1, 0.6, cushions)) * (0.7 + 0.6 * tone);
      rockColor = mix(rockColor * mix(1.0, ${f(M.wets)}, wetted), moss, holds * smoothstep(0.0, 0.3, wetted));
    }
  }
`);
