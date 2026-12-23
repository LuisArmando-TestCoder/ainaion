/** @central The colour the ground takes where the sun does not reach. Each biome's shadow borrows the hue and saturation of the coolest role in the palette that rules it at that time of day, held inside a band of lightness so no shadow turns black or chalky. Painted worlds keep their shadows saturated, which is what makes snow read blue and dunes read violet. */
import { colourOf, toneOf, toOklab, type Colour } from './colour.ts';
import { ROLE_NAMES } from './palette-harmony.ts';
import { DAY_STATES, FLORA_BIOMES, rulingRoles, type DayState, type FloraBiome } from './palettes.ts';
import { DAY_STATE_WGSL } from './day-state.ts';

export const GROUND_PALETTE = {
  shadowDarkest: 0.5,
  shadowLightest: 0.68,
  shadowLeastChroma: 0.09,
  follows: { meadow: 0.25, sand: 0.5, snow: 0.85, rock: 0.4 },
} as const;

const BLUE_AXIS = 2;

function coolestOf(colours: readonly Colour[]): Colour {
  return colours.reduce((coolest, colour) => (toOklab(colour)[BLUE_AXIS] < toOklab(coolest)[BLUE_AXIS] ? colour : coolest));
}

export function groundShadow(biome: FloraBiome, state: DayState): Colour {
  const roles = rulingRoles(biome, state);
  const tone = toneOf(coolestOf(ROLE_NAMES.map((role) => roles[role])));
  const lightness = Math.min(Math.max(tone.lightness, GROUND_PALETTE.shadowDarkest), GROUND_PALETTE.shadowLightest);
  return colourOf({ hue: tone.hue, lightness, chroma: Math.max(tone.chroma, GROUND_PALETTE.shadowLeastChroma) });
}

const f = (value: number): string => value.toFixed(4);
const SHADOWS = FLORA_BIOMES.flatMap((biome) => DAY_STATES.map((state) => groundShadow(biome, state)));

export const GROUND_PALETTE_WGSL = `
${DAY_STATE_WGSL}
const GROUND_SHADOWS = array<vec3f, ${SHADOWS.length}>(
  ${SHADOWS.map((colour) => `vec3f(${colour.map((channel) => f(Math.max(channel, 0))).join(', ')})`).join(',\n  ')}
);
const GROUND_FOLLOWS = vec4f(${FLORA_BIOMES.map((biome) => f(GROUND_PALETTE.follows[biome])).join(', ')});

fn groundShadowAt(biome: u32, states: vec4f) -> vec3f {
  let first = biome * ${DAY_STATES.length}u;
  return GROUND_SHADOWS[first] * states.x + GROUND_SHADOWS[first + 1u] * states.y + GROUND_SHADOWS[first + 2u] * states.z + GROUND_SHADOWS[first + 3u] * states.w;
}

fn ruledShadow(own: vec3f, biome: u32, states: vec4f) -> vec3f {
  return mix(own, groundShadowAt(biome, states), GROUND_FOLLOWS[biome]);
}
`;
