/** @central What makes one part of the caves unlike the next. CHAMBERS is the list of great rooms in the order the way down meets them: each has its own family of ink from near black to near white, the same treatment midnight gives the land, its own neon, and its own concave shape. Two rooms share one CLIMATE. Change a colour, a shape or a climate here and the rock, the moss, the air, the plants and the creatures follow. */
import { fromOklab, linearOf, toOklab, type Colour } from '../colour.ts';

export const CAVE_SHAPES = ['dome', 'ribbed', 'shell', 'ripples', 'ogive', 'cups', 'terraces', 'geode', 'bell', 'petals'] as const;
export type CaveShapeName = (typeof CAVE_SHAPES)[number];

export const CLIMATE_NAMES = ['rain', 'lagoon', 'spores', 'ember', 'frost'] as const;
export type ClimateName = (typeof CLIMATE_NAMES)[number];

export interface Climate {
  readonly fall: number;
  readonly drift: number;
  readonly stretch: number;
  readonly size: number;
  readonly density: number;
  readonly shine: number;
  readonly hazeMetres: number;
  readonly hush: number;
  readonly hertz: number;
  readonly dripsPerSecond: number;
}

export const CAVE_CLIMATES: Readonly<Record<ClimateName, Climate>> = {
  rain: { fall: 5.5, drift: 0.05, stretch: 22, size: 0.006, density: 0.8, shine: 0.7, hazeMetres: 60, hush: 0.05, hertz: 2600, dripsPerSecond: 1.6 },
  lagoon: { fall: -0.01, drift: 0.3, stretch: 1, size: 0.016, density: 0.4, shine: 1.6, hazeMetres: 52, hush: 0.025, hertz: 420, dripsPerSecond: 1.1 },
  spores: { fall: -0.02, drift: 0.5, stretch: 1, size: 0.02, density: 0.75, shine: 1.4, hazeMetres: 54, hush: 0.015, hertz: 700, dripsPerSecond: 0.25 },
  ember: { fall: -0.12, drift: 0.7, stretch: 1.6, size: 0.011, density: 0.55, shine: 3.2, hazeMetres: 58, hush: 0.04, hertz: 180, dripsPerSecond: 0 },
  frost: { fall: 0.45, drift: 0.45, stretch: 1, size: 0.015, density: 0.9, shine: 0.9, hazeMetres: 64, hush: 0.03, hertz: 1100, dripsPerSecond: 0.15 },
};

export interface ChamberLook {
  readonly name: string;
  readonly climate: ClimateName;
  readonly shape: CaveShapeName;
  readonly inks: readonly [dark: string, middle: string, pale: string];
  readonly neon: string;
  readonly radius: number;
  readonly height: number;
  readonly pool: number;
}

export const CHAMBERS: readonly ChamberLook[] = [
  { name: 'fern dome', climate: 'rain', shape: 'dome', inks: ['#02100a', '#1f7a4a', '#d6ffd0'], neon: '#3dff8e', radius: 12, height: 10, pool: 0 },
  { name: 'dripping choir', climate: 'rain', shape: 'ribbed', inks: ['#070f04', '#5f851d', '#f2ffb0'], neon: '#bcff2e', radius: 13, height: 14, pool: 4.5 },
  { name: 'blue lagoon', climate: 'lagoon', shape: 'shell', inks: ['#02081a', '#1458b8', '#bfeaff'], neon: '#1fd0ff', radius: 14, height: 11, pool: 9.5 },
  { name: 'lantern deep', climate: 'lagoon', shape: 'ripples', inks: ['#06041e', '#4a3cc4', '#d9d4ff'], neon: '#6f6bff', radius: 13, height: 12, pool: 8 },
  { name: 'spore cathedral', climate: 'spores', shape: 'ogive', inks: ['#130318', '#a02a96', '#ffd0f4'], neon: '#ff3fd2', radius: 13, height: 19, pool: 0 },
  { name: 'rose hollow', climate: 'spores', shape: 'cups', inks: ['#18030b', '#b83556', '#ffd6cf'], neon: '#ff4a78', radius: 12, height: 11, pool: 0 },
  { name: 'ember drum', climate: 'ember', shape: 'terraces', inks: ['#160401', '#c04f16', '#ffe2a0'], neon: '#ff7a1c', radius: 14, height: 12, pool: 0 },
  { name: 'sulphur geode', climate: 'ember', shape: 'geode', inks: ['#120c02', '#ab8717', '#fff3b0'], neon: '#ffd92e', radius: 13, height: 13, pool: 0 },
  { name: 'frost bell', climate: 'frost', shape: 'bell', inks: ['#040e18', '#4f92bf', '#f2fcff'], neon: '#7df6ff', radius: 13, height: 16, pool: 6 },
  { name: 'pale vault', climate: 'frost', shape: 'petals', inks: ['#10161e', '#9fb4c6', '#ffffff'], neon: '#d8f6ff', radius: 14, height: 13, pool: 0 },
];

export const REST_NEON = '#ffb45c';

export interface Paints {
  readonly dark: Colour;
  readonly middle: Colour;
  readonly pale: Colour;
  readonly neon: Colour;
}

const labOf = (hex: string): Colour => toOklab(linearOf(hex));
const LAB_PAINTS = CHAMBERS.map(({ inks, neon }) => [...inks, neon].map(labOf));

export const neonOf = (hex: string): Colour => linearOf(hex);

export function paintsAt(depth: number): Paints {
  const place = Math.max(0, Math.min(CHAMBERS.length - 1, depth));
  const from = Math.min(CHAMBERS.length - 2, Math.floor(place));
  const share = place - from;
  const [dark, middle, pale, neon] = [0, 1, 2, 3].map((which): Colour => {
    const [a, b] = [LAB_PAINTS[from]![which]!, LAB_PAINTS[from + 1]![which]!];
    return fromOklab([0, 1, 2].map((axis) => a[axis]! + (b[axis]! - a[axis]!) * share) as unknown as Colour).map((channel) => Math.max(0, channel)) as unknown as Colour;
  });
  return { dark: dark!, middle: middle!, pale: pale!, neon: neon! };
}

export function climateAt(depth: number): Climate {
  const place = Math.max(0, Math.min(CHAMBERS.length - 1, depth));
  const from = Math.min(CHAMBERS.length - 2, Math.floor(place));
  const [a, b] = [CAVE_CLIMATES[CHAMBERS[from]!.climate], CAVE_CLIMATES[CHAMBERS[from + 1]!.climate]];
  const share = place - from;
  return Object.fromEntries(Object.entries(a).map(([knob, value]) => [knob, value + (b[knob as keyof Climate] - value) * share])) as unknown as Climate;
}

export const AIR_FOLLOWS = { leapSeconds: 0.25, perSecond: 1.5 } as const;

export interface StirredAir {
  readonly fallen: number;
  readonly drift: number;
}

export function stirredAfter(air: StirredAir | undefined, depth: number, seconds: number): StirredAir {
  const { fall, drift } = climateAt(depth);
  if (!air) return { fallen: 0, drift };
  const passed = Math.max(0, Math.min(AIR_FOLLOWS.leapSeconds, seconds));
  return { fallen: air.fallen + fall * passed, drift: air.drift + (drift - air.drift) * AIR_FOLLOWS.perSecond * passed };
}
