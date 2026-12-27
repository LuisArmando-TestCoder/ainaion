/** @central The golden valley as causes: a river winds as one level line of a stream, hills rise from it, one peak stands over all, and the guilds below say what each kind of plant can live on. Nothing here says where a plant stands; the years decide that. */
import { smoothstep } from '../../src/engine/math/smoothstep.ts';
import { fbm3, gradientNoise3 } from '../../src/engine/world/noise.ts';
import { conditionsOf, createEcology, type Ecology, type Flat, type Guild, type Land, landingOf, meandering, metresToLine, toSegment, trailFrom, type Waterfall, type Waterside, watersideAt, type Year } from '../../src/engine/world/woodland/index.ts';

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

const fallAt = (aside: number, half: number, down: number): Waterfall => ({ lip: [VALLEY.bluff[0] + 13.2, VALLEY.bluffTall + 2 - down, VALLEY.bluff[1] + aside], outward: [1, 0], half, drop: VALLEY.bluffTall + 2 - down, pushes: 2.4, thick: 0.35 });
const POOL_MIDDLE: Flat = [VALLEY.bluff[0] + 19, VALLEY.bluff[1]];
export const FALLS: readonly Waterfall[] = [fallAt(0, 6.5, 0), fallAt(-11.5, 1.1, 5), fallAt(10.8, 1.6, 2.5)];
const nearestRiver = riverPoints.reduce((best, point) => (Math.hypot(point[0] - POOL_MIDDLE[0], point[1] - POOL_MIDDLE[1]) < Math.hypot(best[0] - POOL_MIDDLE[0], best[1] - POOL_MIDDLE[1]) ? point : best));
export const toOutlet = (x: number, z: number): number => toSegment([POOL_MIDDLE, nearestRiver], x, z);
export const toPool = (x: number, z: number): number => Math.min(toSegment(landingOf(FALLS[0]!), x, z) - POOL.reach, toOutlet(x, z) - POOL.outlet);
export const toWater = (x: number, z: number): number => Math.min(toRiver(x, z) - VALLEY.river, toPool(x, z));
export const watersideOf = (x: number, z: number): Waterside => watersideAt(toWater(x, z), toSegment(landingOf(FALLS[0]!), x, z));
export const POOL = { reach: 10, sheer: 13, half: 15, deep: 1.6, outlet: 4.5 } as const;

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
  const chute = 1 - smoothstep(POOL.half - 2, POOL.half + 2, Math.abs(z - bz) + 1.6 * gradientNoise3(x / 4, 0.5, z / 4, VALLEY.seed + 11));
  const ragged = 0.9 * gradientNoise3(z / 2.2, 0.5, 0.5, VALLEY.seed + 12) + 0.5 * gradientNoise3(z / 0.9, 0.5, 0.5, VALLEY.seed + 13);
  const sheer = x > bx ? 1 - smoothstep(POOL.sheer - 1.6, POOL.sheer - 0.4, x - bx + ragged) : 1 - stepped;
  const bluff = VALLEY.bluffTall * ((1 - stepped) * (1 - chute) + sheer * chute) * smoothstep(5, 9, away);
  const pool = 1 - smoothstep(-2, 0.6, toPool(x, z) + 1.6 * gradientNoise3(x / 4, 0.5, z / 4, VALLEY.seed + 14));
  const ground = bluff + smoothstep(VALLEY.river - 1, 13, away) * 2.2 - 1.1 * (1 - smoothstep(VALLEY.river - 2.5, VALLEY.river + 0.8, away)) + hills + peak * smoothstep(8, 40, away) + crags + 0.35 * gradientNoise3(x / 5, 0.5, z / 5, VALLEY.seed + 6) * smoothstep(5, 14, away);
  return x - bx > POOL.sheer - 0.5 ? ground * (1 - pool) - POOL.deep * pool : ground;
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

export const isUnderFalls = (x: number, z: number, room: number): boolean => toPool(x, z) < room || (Math.abs(z - VALLEY.bluff[1]) < FALLS[0]!.half + 1 + room && Math.abs(x - VALLEY.bluff[0]) < POOL.sheer + 2 + room);
