/** @central What each emotion does to the music; every song `feels` exactly one. `contours` and `reach` shape its melodies: joy climbs and ranges widely, sadness falls and stays narrow. `resolves` is where a phrase may come home: in every answer, only when a theme or a whole round closes, or never; until then another voice brings the home note. `rubato` is how far the tempo breathes. `colour` retunes the passing notes of the melody to the seventh or the eleventh overtone, between the keys of a piano. `slides` is how many cents below its place a sung note begins. `clouds` is how far a theme drifts from a played instrument into grains. `shadow` is how strongly the theme sounds beneath itself four times slower, and `endless` a line that keeps climbing, or falling when it is negative, and never arrives. `water` is the fluid the singer drifts in: how many eddies, how fast, how thick and how much it is stirred; `enters` are the ways the singer comes in, one after the other. */
import type { Water } from './flow.ts';
import { SPAN_SECONDS } from './meter.ts';
import type { Way } from './singer.ts';
import { hertzOf, TUNING } from './tuning.ts';

export type Contour = 'arch' | 'fall' | 'wave' | 'rise';
export type Contours = Readonly<Record<Contour, number>>;
export type Resolves = 'answer' | 'theme' | 'round' | 'never';
export type Colour = 'pure' | 'seventh' | 'eleventh';
export type Emotion = 'joy' | 'peace' | 'courage' | 'wonder' | 'longing' | 'solitude' | 'awe' | 'mystery' | 'dread' | 'drive';

export interface Feeling {
  readonly contours: Contours;
  readonly reach: readonly [least: number, most: number];
  readonly resolves: Resolves;
  readonly rubato: number;
  readonly colour: Colour;
  readonly slides: number;
  readonly clouds: number;
  readonly shadow: number;
  readonly endless: number;
  readonly water: Water;
  readonly enters: readonly [Way, ...Way[]];
}

export const EMOTIONS: Readonly<Record<Emotion, Feeling>> = {
  joy: { contours: { arch: 0.4, fall: 0.1, wave: 0.1, rise: 0.4 }, reach: [4, 6], resolves: 'answer', rubato: 0.02, colour: 'pure', slides: 0, clouds: 0, shadow: 0, endless: 0, water: { eddies: 6, speed: 0.7, viscosity: 0.001, stirred: 0.8 }, enters: ['after', 'canon', 'emerging'] },
  peace: { contours: { arch: 0.5, fall: 0.4, wave: 0.1, rise: 0 }, reach: [3, 4], resolves: 'answer', rubato: 0.04, colour: 'pure', slides: 20, clouds: 0.3, shadow: 0.35, endless: 0, water: { eddies: 3, speed: 0.35, viscosity: 0.004, stirred: 0.3 }, enters: ['over', 'after', 'emerging'] },
  courage: { contours: { arch: 0.45, fall: 0.05, wave: 0.05, rise: 0.45 }, reach: [4, 6], resolves: 'theme', rubato: 0.03, colour: 'pure', slides: 30, clouds: 0.1, shadow: 0.7, endless: 0, water: { eddies: 5, speed: 0.8, viscosity: 0.001, stirred: 0.7 }, enters: ['canon', 'after', 'over'] },
  wonder: { contours: { arch: 0.4, fall: 0, wave: 0.3, rise: 0.3 }, reach: [4, 6], resolves: 'theme', rubato: 0.04, colour: 'eleventh', slides: 40, clouds: 0.7, shadow: 0.35, endless: 0.35, water: { eddies: 7, speed: 0.6, viscosity: 0.0015, stirred: 0.6 }, enters: ['emerging', 'over', 'canon'] },
  longing: { contours: { arch: 0.35, fall: 0.6, wave: 0.05, rise: 0 }, reach: [2, 4], resolves: 'theme', rubato: 0.07, colour: 'seventh', slides: 90, clouds: 0.3, shadow: 0.9, endless: 0, water: { eddies: 3, speed: 0.45, viscosity: 0.003, stirred: 0.3 }, enters: ['over', 'emerging', 'after'] },
  solitude: { contours: { arch: 0.3, fall: 0.7, wave: 0, rise: 0 }, reach: [2, 3], resolves: 'round', rubato: 0.08, colour: 'seventh', slides: 70, clouds: 0.5, shadow: 0.5, endless: 0, water: { eddies: 2, speed: 0.3, viscosity: 0.004, stirred: 0.2 }, enters: ['over', 'after'] },
  awe: { contours: { arch: 0.5, fall: 0, wave: 0, rise: 0.5 }, reach: [3, 5], resolves: 'round', rubato: 0.05, colour: 'pure', slides: 50, clouds: 0.5, shadow: 1, endless: 0.8, water: { eddies: 4, speed: 0.6, viscosity: 0.002, stirred: 0.6 }, enters: ['canon', 'over', 'emerging'] },
  mystery: { contours: { arch: 0.2, fall: 0.3, wave: 0.5, rise: 0 }, reach: [3, 5], resolves: 'round', rubato: 0.06, colour: 'eleventh', slides: 60, clouds: 0.9, shadow: 0.4, endless: -0.4, water: { eddies: 8, speed: 0.55, viscosity: 0.001, stirred: 0.7 }, enters: ['emerging', 'after', 'canon'] },
  dread: { contours: { arch: 0, fall: 0.6, wave: 0.4, rise: 0 }, reach: [2, 3], resolves: 'never', rubato: 0.08, colour: 'seventh', slides: 110, clouds: 0.8, shadow: 0.5, endless: -0.5, water: { eddies: 4, speed: 0.35, viscosity: 0.003, stirred: 0.5 }, enters: ['over', 'emerging'] },
  drive: { contours: { arch: 0.3, fall: 0, wave: 0.1, rise: 0.6 }, reach: [4, 6], resolves: 'theme', rubato: 0, colour: 'pure', slides: 0, clouds: 0, shadow: 0.6, endless: 0.7, water: { eddies: 8, speed: 0.9, viscosity: 0.0005, stirred: 1 }, enters: ['alone', 'over'] },
};

export const COLOURS: Readonly<Record<Colour, Readonly<Record<number, number>>>> = {
  pure: {},
  seventh: { 3: 7 / 6, 6: 7 / 5, 10: 7 / 4 },
  eleventh: { 5: 11 / 8, 6: 11 / 8, 8: 13 / 8, 9: 13 / 8 },
};

export const RUBATO_SECONDS = 2 * SPAN_SECONDS;

export const rubatoAt = (depth: number, played: number): number => 1 + depth * Math.sin((2 * Math.PI * played) / RUBATO_SECONDS);

export function colourCents(colour: Colour, pitch: number, root: number): number {
  const { stepsPerOctave } = TUNING;
  const above = (((pitch - root) % stepsPerOctave) + stepsPerOctave) % stepsPerOctave;
  const ratio = COLOURS[colour][above];
  return ratio === undefined ? 0 : 1200 * Math.log2(ratio / (hertzOf(root + above) / hertzOf(root)));
}
