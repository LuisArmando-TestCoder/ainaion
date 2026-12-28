/** @central Bare rock where falling water keeps it wet: dark in its seams, and under cushions of moss that gather in patches and hold on even where the rock is steep. A planet names the places in its `cover.mossed`; one that names none paints its rock as before. What is wet also shines: `sheen` is the sky and the sun that a wet wall or the damp sand of a shore gives back. */
import { type GroundCover, mostOfWgsl } from '../../world/planet-recipe.ts';
import { RIVER_SHORE } from '../../world/rivers/shore-look.ts';
import { f, vec3 } from './wgsl-values.ts';

export const MOSSED_ROCK = { moss: [0.062, 0.1, 0.022], young: [0.112, 0.15, 0.034], wets: 0.42, sheen: { sky: 0.4, sun: 0.07, sharp: 34 }, metres: [1.6, 0.42], holds: [-0.42, 0.02], seams: 0.35 } as const;

const M = MOSSED_ROCK;

export const mossedRockWgsl = ({ mossed = [] }: GroundCover): string => (mossed.length === 0 ? '' : `
  var glistens = 0.0;
  if (rock > 0.01) {
    let wetted = ${mostOfWgsl(mossed, 'up')} * smoothstep(0.0, 0.25, steepness);
    if (wetted > 0.0) {
      let cushions = gradientNoise3(p / ${f(M.metres[0])}, SEED + 541u) + 0.6 * gradientNoise3(p / ${f(M.metres[1])}, SEED + 542u);
      let holds = smoothstep(${M.holds.map(f).join(', ')}, cushions + ${f(M.seams)} * (wetted - 0.5));
      let moss = mix(${vec3(M.moss)}, ${vec3(M.young)}, smoothstep(-0.1, 0.6, cushions)) * (0.7 + 0.6 * tone);
      let held = holds * smoothstep(0.0, 0.3, wetted) * smoothstep(0.25, 0.6, stoneStands);
      glistens = wetted * (1.0 - 0.8 * held);
      rockColor = mix(rockColor * mix(1.0, ${f(M.wets)}, wetted), moss, held);
    }
  }
`);

export const wetSheenWgsl = ({ mossed = [], shore }: GroundCover): string => (mossed.length === 0 ? '' : `  let shines = rock * ${shore ? `max(glistens, bank.damp * ${f(RIVER_SHORE.sheen)})` : 'glistens'};
  if (shines > 0.0) {
    let thrownBack = reflect(-view, n);
    let glance = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 5.0);
    color += shines * (skyAmbient(normalize(thrownBack + up * 0.2), sun) * glance * ${f(M.sheen.sky)} + sunLight * shadow * pow(clamp(dot(n, normalize(sun + view)), 0.0, 1.0), ${f(M.sheen.sharp)}) * ${f(M.sheen.sun)});
  }
`);
