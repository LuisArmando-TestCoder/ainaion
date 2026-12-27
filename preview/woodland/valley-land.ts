/** @central The golden valley as causes: a river winds as one level line of a stream, hills rise from it, one peak stands over all, and the guilds below say what each kind of plant can live on. Nothing here says where a plant stands; the years decide that. */
import { smoothstep } from '../../src/engine/math/smoothstep.ts';
import { fbm3, gradientNoise3 } from '../../src/engine/world/noise.ts';
import { conditionsOf, createEcology, type Ecology, type Guild, type Land, meandering, metresToLine, trailFrom, type Year } from '../../src/engine/world/woodland/index.ts';

export const VALLEY = { side: 112, metres: 3, seed: 8, river: 5.5, level: 0, years: 260, stormYear: 150, peak: [62, 74], peakTall: 62, bluff: [-60, 4], bluffTall: 30, stairs: 6, floods: 17 } as const;
export const HALF = (VALLEY.side * VALLEY.metres) / 2;

export const GUILDS = {
  conifer: { tall: 14, covers: 0.66, catches: 0.5, grows: 2.3, breathes: 0.06, dies: 0.035, wet: [0.3, 0.17], warmth: [0.76, 0.17], steepest: 1.3, hungry: 0.12 },
  autumn: { tall: 11, covers: 0.62, catches: 0.5, grows: 2.4, breathes: 0.065, dies: 0.04, wet: [0.34, 0.15], warmth: [0.99, 0.1], steepest: 1, hungry: 0.2 },
  red: { tall: 2.2, covers: 0.55, catches: 0.8, grows: 1.5, breathes: 0.1, dies: 0.09, wet: [0.2, 0.12], warmth: [0.86, 0.12], steepest: 1.2, hungry: 0.1 },
  green: { tall: 1.8, covers: 0.55, catches: 0.8, grows: 1.6, breathes: 0.1, dies: 0.09, wet: [0.45, 0.16], warmth: [0.96, 0.12], steepest: 1.1, hungry: 0.14 },
  pink: { tall: 1.4, covers: 0.5, catches: 0.8, grows: 1.7, breathes: 0.1, dies: 0.1, wet: [0.6, 0.16], warmth: [1, 0.1], steepest: 0.8, hungry: 0.16 },
  grass: { tall: 0.5, covers: 0.8, catches: 1.1, grows: 2.2, breathes: 0.14, dies: 0.3, wet: [0.3, 0.4], warmth: [0.85, 0.35], steepest: 1.4, hungry: 0.05 },
  yellow: { tall: 0.3, covers: 0.9, catches: 1.2, grows: 1.9, breathes: 0.12, dies: 0.24, wet: [0.22, 0.25], warmth: [0.9, 0.22], steepest: 1.1, hungry: 0.03 },
} as const satisfies Record<string, Guild>;

export type GuildName = keyof typeof GUILDS;

const river = trailFrom(meandering({ toward: [0, 1], metres: 74, swing: 0.55, seed: VALLEY.seed }), [-14, -HALF - 40], HALF * 2 + 160);
export const riverPoints = river.points.filter((_, index) => index % 6 === 0);
export const toRiver = metresToLine(riverPoints);

export function valleyHeight(x: number, z: number): number {
  const away = toRiver(x, z);
  const [px, pz] = VALLEY.peak;
  const peak = VALLEY.peakTall * Math.exp(-((Math.hypot(x - px, z - pz) / 46) ** 2));
  const hills = smoothstep(9, 95, away) * (17 + 24 * fbm3(x / 85, 0.5, z / 85, VALLEY.seed + 2, 3));
  const crags = smoothstep(12, 40, away) * 7 * Math.max(0, gradientNoise3(x / 24, 0.5, z / 24, VALLEY.seed + 5) - 0.12);
  const [bx, bz] = VALLEY.bluff;
  const edge = Math.hypot((x - bx) * 0.8, (z - bz) * 0.42) + 3 * gradientNoise3(x / 11, 0.5, z / 11, VALLEY.seed + 7) + 2.2 * Math.abs(gradientNoise3(x / 4.4, 0.5, z / 3.6, VALLEY.seed + 9)) + 0.7 * gradientNoise3(x / 1.7, 0.5, z / 1.7, VALLEY.seed + 10);
  const down = Math.max(0, Math.min(1, (edge - 10) / 11)) * VALLEY.stairs;
  const stepped = (Math.floor(down) + smoothstep(0.62, 0.95, down % 1)) / VALLEY.stairs;
  const bluff = VALLEY.bluffTall * (1 - stepped) * smoothstep(5, 9, away);
  return bluff + smoothstep(VALLEY.river - 1, 13, away) * 2.2 - 1.1 * (1 - smoothstep(VALLEY.river - 2.5, VALLEY.river + 0.8, away)) + hills + peak * smoothstep(8, 40, away) + crags + 0.35 * gradientNoise3(x / 5, 0.5, z / 5, VALLEY.seed + 6) * smoothstep(5, 14, away);
}

export interface LivedValley {
  readonly land: Land;
  readonly wet: Float32Array;
  readonly slope: Float32Array;
  readonly sunlit: Float32Array;
  readonly ecology: Ecology<GuildName>;
  readonly years: readonly Year[];
}

export const spotOf = (cell: number): readonly [number, number] => [((cell % VALLEY.side) + 0.5) * VALLEY.metres - HALF, (Math.floor(cell / VALLEY.side) + 0.5) * VALLEY.metres - HALF];
export const cellAt = (x: number, z: number): number => {
  const place = (metres: number): number => Math.max(0, Math.min(VALLEY.side - 1, Math.floor((metres + HALF) / VALLEY.metres)));
  return place(z) * VALLEY.side + place(x);
};
export const isStormy = (cell: number): boolean => Math.abs(spotOf(cell)[0] + spotOf(cell)[1] * 0.5) < 45;

export function liveValley(): LivedValley {
  const { side, metres, years, stormYear, river: half } = VALLEY;
  const land: Land = { side, metres, heights: Float32Array.from({ length: side * side }, (_, cell) => valleyHeight(...spotOf(cell))) };
  const conditions = conditionsOf(land);
  const ecology = createEcology(land, conditions, GUILDS, (cell) => toRiver(...spotOf(cell)) < half);
  const lived = Array.from({ length: years }, (_, year) => {
    if (year === stormYear) ecology.strike((cell) => (isStormy(cell) ? 0.15 : 1));
    return ecology.year();
  });
  return { land, wet: conditions.wet, slope: conditions.slope, sunlit: conditions.sunlit, ecology, years: lived };
}

export const FALLS = { from: 9, deep: 26, half: 19 };

export function fallsRunAt(x: number, z: number): number {
  const [along, across] = [x - VALLEY.bluff[0], (z - VALLEY.bluff[1]) / FALLS.half];
  if (along < FALLS.from || along > FALLS.from + FALLS.deep || Math.abs(across) > 1) return -1;
  return gradientNoise3(z / 4.2, x / 20, 0.5, 81) + 0.5 * gradientNoise3(z / 1.3, x / 9, 0.5, 82) + 0.2 - 0.4 * Math.abs(across) ** 3;
}

export const isUnderFalls = (x: number, z: number, room: number): boolean => [-room, 0, room].some((dx) => [-room, 0, room].some((dz) => fallsRunAt(x + dx, z + dz) > 0));
