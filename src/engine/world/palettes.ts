/** @central Every painted palette and where it rules: PALETTES holds each one as lit colours with the shadowed colour seen beside them, most-seen colour first; BIOME_STATES says which palette rules each biome at dawn, by day, at dusk and at midnight; every palette is passed through the colour theory guardrails before anything is painted with it. */
import { blended, colourOf, toneOf, type Colour } from './colour.ts';
import { harmonised, paintsIn, rolesOf, ROLE_NAMES, type Paint, type PaintTable, type Roles } from './palette-harmony.ts';

export const PALETTES = {
  winter: {
    sky: ['#6492e2', '#425985'],
    periwinkle: ['#bbade7', '#4c4574'],
    lilac: ['#cda8df', '#604868'],
    orchid: ['#db97ca', '#734b66'],
    rose: ['#e1b2c3', '#b1717f'],
    peach: ['#e2a294', '#ac7d76'],
    snow: ['#ded1e9', '#9998a2'],
    ice: ['#96b6d0', '#2b4c63'],
    glacier: ['#5394c6', '#356485'],
    amber: ['#e7b766', '#8a4a28'],
  },
  provence: {
    sky: ['#9fb5df', '#5b6fa7'],
    sea: ['#4674c7', '#2135a6'],
    iris: ['#5b43bf', '#463882'],
    plum: ['#6d557c', '#281731'],
    poppy: ['#da8266', '#914f3d'],
    straw: ['#d9be66', '#938347'],
    sand: ['#e5c0ab', '#9b766b'],
    leaf: ['#9ea46d', '#4c523a'],
    cloud: ['#c7c8d5', '#6d6e72'],
  },
  stormlight: {
    wheat: ['#ddc374', '#7e6f46'],
    gold: ['#ecd163', '#cca947'],
    moss: ['#a3a942', '#5e6430'],
    ember: ['#d38d5c', '#845031'],
    clay: ['#bc9175', '#563e30'],
    slate: ['#696789', '#49476c'],
    ash: ['#a49794', '#434140'],
  },
  abyss: {
    lagoon: ['#5fa4ad', '#112f3b'],
    seafoam: ['#7cdcc9', '#346f69'],
    glow: ['#83f9ab', '#468f5f'],
    lime: ['#99ed61', '#5e9b46'],
    pearl: ['#daf2e7', '#97a696'],
    deep: ['#0c233e', '#01061b'],
  },
  neon: {
    ultraviolet: ['#6627ca', '#15025e'],
    violet: ['#922be3', '#58158a'],
    cobalt: ['#1d3cb0', '#09155c'],
    pink: ['#eb87cd', '#8b2378'],
    lime: ['#b2d355', '#92b14b'],
    cyan: ['#4994c2', '#255676'],
  },
  crimsonWinter: {
    rose: ['#de6d7d', '#ae4d6d'],
    vermilion: ['#e46242', '#c64a33'],
    sky: ['#a1afe6', '#4a5595'],
    snow: ['#e7cbe6', '#a796af'],
    periwinkle: ['#b7afe1', '#6f6897'],
    magenta: ['#c5499d', '#8d4f7d'],
    lilac: ['#b195c0', '#7f6689'],
    amber: ['#d9af69', '#978b68'],
  },
  violetNight: {
    violet: ['#927ee0', '#5c49ad'],
    indigo: ['#737cd5', '#5261a9'],
    orchid: ['#cb93e4', '#8d5fa2'],
    pearl: ['#ddc4d1', '#938c98'],
    teal: ['#6ca4bc', '#366b7e'],
    lamp: ['#e7c173', '#b69960'],
    pink: ['#e2a2d8', '#a26f9a'],
    peach: ['#e5b69f', '#b6917e'],
  },
  porcelainSnow: {
    porcelain: ['#a0b6f5', '#677cc9'],
    glaze: ['#d5ddf9', '#c3ccdf'],
  },
  polarDay: {
    lagoon: ['#5da4d1', '#438bb1'],
    porcelain: ['#d7d3cc', '#a3a4ab'],
    sky: ['#8ba6e0', '#657ba8'],
    blush: ['#f1c6b4', '#b78b71'],
    sandstone: ['#e2c8a5', '#95883f'],
    periwinkle: ['#b5ace4', '#736a93'],
    mint: ['#b3dfdc', '#7fa69d'],
    rose: ['#e3a4ae', '#774f5b'],
    moss: ['#b1b887', '#676c2e'],
  },
  flamingoSunset: {
    flamingo: ['#e4859e', '#ad4c6f'],
    apricot: ['#f0aa74', '#d57453'],
    magenta: ['#c469ab', '#6f2d61'],
    purple: ['#ab43b9', '#430e51'],
    gold: ['#f4c085', '#e7a254'],
    cream: ['#fae7e2', '#e7c9cf'],
  },
  tealStormNight: {
    teal: ['#2b565f', '#071a20'],
    lantern: ['#a3885a', '#4b432b'],
    pine: ['#49645f', '#182d29'],
    fog: ['#686f65', '#313532'],
    ember: ['#da855b', '#664432'],
    olive: ['#686d52', '#373a27'],
  },
  moonlitSnow: {
    moonblue: ['#a7b2f3', '#384b9a'],
    moonwhite: ['#faf6ed', '#bdb8c7'],
    periwinkle: ['#a49ee7', '#544c81'],
    berry: ['#c8627a', '#8a4653'],
    lamp: ['#e1b8a7', '#9f5c54'],
    teal: ['#5990b9', '#2a4e61'],
    orchid: ['#c37eda', '#654c6d'],
  },
  redLanternNight: {
    vermilion: ['#c55c38', '#6f3b34'],
    ember: ['#d37748', '#754630'],
    teal: ['#183440', '#091e2b'],
    rosewood: ['#7b4d51', '#4f2e33'],
    goldleaf: ['#d1ad4c', '#8d7736'],
    apricot: ['#d3984e', '#7a5d37'],
    lagoon: ['#214a52', '#15363d'],
  },
} as const satisfies Record<string, PaintTable>;

export type PaletteName = keyof typeof PALETTES;

export const FLORA_BIOMES = ['meadow', 'sand', 'snow', 'rock'] as const;
export type FloraBiome = (typeof FLORA_BIOMES)[number];

export const DAY_STATES = ['dawn', 'day', 'dusk', 'midnight'] as const;
export type DayState = (typeof DAY_STATES)[number];

export const DERIVED = 'derived from the day palette';
export type Ruling = PaletteName | typeof DERIVED;

export const BIOME_STATES: Readonly<Record<FloraBiome, Readonly<Record<DayState, Ruling>>>> = {
  meadow: { dawn: DERIVED, day: 'provence', dusk: 'flamingoSunset', midnight: 'violetNight' },
  sand: { dawn: DERIVED, day: 'stormlight', dusk: 'redLanternNight', midnight: 'tealStormNight' },
  snow: { dawn: 'porcelainSnow', day: 'winter', dusk: 'crimsonWinter', midnight: 'moonlitSnow' },
  rock: { dawn: DERIVED, day: 'polarDay', dusk: DERIVED, midnight: 'abyss' },
};

export const DAY_TURNS = {
  dawnWhite: [0.93, 0.95, 1],
  dawnTowardWhite: 0.45,
  dawnChromaKept: 0.7,
  duskWarm: [1, 0.55, 0.3],
  duskTowardWarm: 0.38,
  duskShadowsDeeper: 0.6,
  midnightBlue: [0.08, 0.12, 0.34],
  midnightTowardBlue: 0.55,
} as const;

const harmonisedPalettes = new Map<PaletteName, readonly Paint[]>();

export function paletteOf(name: PaletteName): readonly Paint[] {
  const known = harmonisedPalettes.get(name);
  if (known) return known;
  const palette = harmonised(paintsIn(PALETTES[name]));
  harmonisedPalettes.set(name, palette);
  return palette;
}

export function dayPaletteOf(biome: FloraBiome): PaletteName {
  return BIOME_STATES[biome].day as PaletteName;
}

export function paintOf(biome: FloraBiome, paint: string): Paint {
  const found = paletteOf(dayPaletteOf(biome)).find((each) => each.name === paint);
  if (!found) throw new Error(`the ${dayPaletteOf(biome)} palette that rules ${biome} has no paint called ${paint}`);
  return found;
}

function everyRole(roles: Roles, turn: (colour: Colour, role: (typeof ROLE_NAMES)[number]) => Colour): Roles {
  return Object.fromEntries(ROLE_NAMES.map((role) => [role, turn(roles[role], role)])) as unknown as Roles;
}

function deeper(colour: Colour, kept: number): Colour {
  const tone = toneOf(colour);
  return colourOf({ ...tone, lightness: tone.lightness * kept });
}

export function turnedTo(state: DayState, day: Roles): Roles {
  if (state === 'dawn') {
    return everyRole(day, (colour) => {
      const paler = toneOf(blended(colour, DAY_TURNS.dawnWhite, DAY_TURNS.dawnTowardWhite));
      return colourOf({ ...paler, chroma: paler.chroma * DAY_TURNS.dawnChromaKept });
    });
  }
  if (state === 'dusk') return everyRole(day, (colour, role) => (role === 'dark' ? deeper(colour, DAY_TURNS.duskShadowsDeeper) : blended(colour, DAY_TURNS.duskWarm, DAY_TURNS.duskTowardWarm)));
  if (state === 'midnight') return everyRole(day, (colour) => blended(colour, DAY_TURNS.midnightBlue, DAY_TURNS.midnightTowardBlue));
  return day;
}

export function rulingRoles(biome: FloraBiome, state: DayState): Roles {
  const ruling = BIOME_STATES[biome][state];
  const day = rolesOf(paletteOf(dayPaletteOf(biome)));
  return ruling === DERIVED ? turnedTo(state, day) : rolesOf(paletteOf(ruling));
}
