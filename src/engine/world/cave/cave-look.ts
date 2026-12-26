/** @central What makes one cave unlike the next. CHAMBERS is the list of great caves in the order the way down meets them: each has its own family of ink from near black to near white, the same treatment midnight gives the land, its own neon, its own stone, its own weather, and its own shape and size. A cave lies along an axis: long is half the length of that axis, radius half its width, and turns is where it points, in degrees off straight in. Change a colour, a shape or a size here and the rock, the moss, the air, the plants and the creatures follow. */
import { fromOklab, linearOf, toOklab, type Colour } from '../colour.ts';

export const CAVE_SHAPES = ['bore', 'arches', 'grotto', 'nave', 'hallway', 'dome', 'petals', 'tower', 'ripples', 'cups'] as const;
export type CaveShapeName = (typeof CAVE_SHAPES)[number];

export const CLIMATE_NAMES = ['mossy', 'lagoon', 'thorns', 'painted', 'spores', 'dripping', 'frost'] as const;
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
  mossy: { fall: 0.02, drift: 0.3, stretch: 1, size: 0.012, density: 0.3, shine: 0.9, hazeMetres: 90, hush: 0.018, hertz: 520, dripsPerSecond: 0.5 },
  lagoon: { fall: -0.01, drift: 0.3, stretch: 1, size: 0.014, density: 0.35, shine: 1.4, hazeMetres: 62, hush: 0.025, hertz: 420, dripsPerSecond: 1.2 },
  thorns: { fall: 0.02, drift: 0.35, stretch: 1, size: 0.013, density: 0.45, shine: 1.5, hazeMetres: 54, hush: 0.02, hertz: 300, dripsPerSecond: 0.8 },
  painted: { fall: -0.02, drift: 0.4, stretch: 1, size: 0.014, density: 0.3, shine: 0.8, hazeMetres: 80, hush: 0.014, hertz: 700, dripsPerSecond: 0.1 },
  spores: { fall: -0.05, drift: 0.5, stretch: 1, size: 0.036, density: 4.4, shine: 2.6, hazeMetres: 105, hush: 0.035, hertz: 190, dripsPerSecond: 0 },
  dripping: { fall: 0.01, drift: 0.3, stretch: 1, size: 0.012, density: 0.3, shine: 1.1, hazeMetres: 95, hush: 0.016, hertz: 620, dripsPerSecond: 3.4 },
  frost: { fall: 0.4, drift: 0.45, stretch: 1, size: 0.015, density: 0.8, shine: 0.9, hazeMetres: 70, hush: 0.03, hertz: 1100, dripsPerSecond: 0 },
};

export interface PoolLook {
  readonly along: number;
  readonly aside: number;
  readonly radius: number;
}

export interface ChamberLook {
  readonly name: string;
  readonly climate: ClimateName;
  readonly shape: CaveShapeName;
  readonly inks: readonly [dark: string, middle: string, pale: string];
  readonly neon: string;
  readonly stone: string;
  readonly bright: number;
  readonly turns: number;
  readonly long: number;
  readonly radius: number;
  readonly height: number;
  readonly waist: number;
  readonly rough: number;
  readonly sways: number;
  readonly clear: number;
  readonly pools: readonly PoolLook[];
  readonly film: number;
}

const ROCK = { stone: '#9d9b9b', bright: 0, waist: 0.2, rough: 0.32, sways: 0, clear: 1.5, pools: [], film: 0 } as const;

export const CHAMBERS: readonly ChamberLook[] = [
  { ...ROCK, name: 'white bore', climate: 'mossy', shape: 'bore', inks: ['#04140c', '#3f9a62', '#eafff0'], neon: '#2fff7e', stone: '#f4f6f0', bright: 0.85, turns: 28, long: 14, radius: 6.4, height: 10.8, waist: 0.41, rough: 0.1 },
  { ...ROCK, name: 'blue gorge', climate: 'lagoon', shape: 'arches', inks: ['#02081a', '#1458b8', '#bfeaff'], neon: '#1fb4ff', turns: -34, long: 18, radius: 9.5, height: 11, clear: 2, pools: [{ along: -11, aside: 7, radius: 4.6 }, { along: 9, aside: -7, radius: 4.6 }] },
  { ...ROCK, name: 'violet thorns', climate: 'thorns', shape: 'grotto', inks: ['#0b0320', '#6a35c9', '#e6d2ff'], neon: '#a45bff', turns: 38, long: 11, radius: 13, height: 13, rough: 0.22, sways: 4.2, clear: 2.1 },
  { ...ROCK, name: 'painted nave', climate: 'painted', shape: 'nave', inks: ['#1c0512', '#cf5c93', '#ffe3ee'], neon: '#ff6fb4', stone: '#e8b9c9', bright: 0.45, turns: -30, long: 17, radius: 6.8, height: 9.5, rough: 0.12, clear: 1.8 },
  { ...ROCK, name: 'giant hallway', climate: 'spores', shape: 'hallway', inks: ['#1a0601', '#cf5c17', '#ffe0a6'], neon: '#ff8a24', turns: 12, long: 50, radius: 9, height: 18, rough: 0.24, clear: 1.7 },
  { ...ROCK, name: 'liana dome', climate: 'dripping', shape: 'dome', inks: ['#120c02', '#ab8717', '#fff3b0'], neon: '#ffd92e', turns: -20, long: 0, radius: 24, height: 21, waist: 0.12, rough: 0.3, film: 0.05 },
  { ...ROCK, name: 'white vault', climate: 'frost', shape: 'tower', inks: ['#10161e', '#9fb4c6', '#ffffff'], neon: '#d8f6ff', stone: '#eef2f6', bright: 0.6, turns: 0, long: 6, radius: 11, height: 40, sways: 4.4 },
];

export const chamberNamed = (climate: ClimateName): number => CHAMBERS.findIndex((chamber) => chamber.climate === climate);

export const REST_LOOKS: readonly { readonly shape: CaveShapeName; readonly height: number }[] = [
  { shape: 'cups', height: 7 },
  { shape: 'ripples', height: 7.5 },
  { shape: 'petals', height: 7 },
];

export const REST_NEON = '#ffb45c';

export interface Paints {
  readonly dark: Colour;
  readonly middle: Colour;
  readonly pale: Colour;
  readonly neon: Colour;
  readonly light: Colour;
}

const PALES = 0.8;
const labOf = (hex: string): Colour => toOklab(linearOf(hex));
const mixed = (a: Colour, b: Colour, share: number): Colour => [0, 1, 2].map((axis) => a[axis]! + (b[axis]! - a[axis]!) * share) as unknown as Colour;
export const lightOf = ({ neon, stone, bright }: ChamberLook): Colour => mixed(linearOf(neon), linearOf(stone), PALES * bright);
const LAB_PAINTS = CHAMBERS.map((look) => [...[...look.inks, look.neon].map(labOf), toOklab(lightOf(look))]);

export const neonOf = (hex: string): Colour => linearOf(hex);

export function paintsAt(depth: number): Paints {
  const place = Math.max(0, Math.min(CHAMBERS.length - 1, depth));
  const from = Math.min(CHAMBERS.length - 2, Math.floor(place));
  const share = place - from;
  const [dark, middle, pale, neon, light] = [0, 1, 2, 3, 4].map((which): Colour => {
    const [a, b] = [LAB_PAINTS[from]![which]!, LAB_PAINTS[from + 1]![which]!];
    return fromOklab(mixed(a, b, share)).map((channel) => Math.max(0, channel)) as unknown as Colour;
  });
  return { dark: dark!, middle: middle!, pale: pale!, neon: neon!, light: light! };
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
