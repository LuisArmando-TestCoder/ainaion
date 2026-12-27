/** @central Where everything in the valley stands. The years of valley-land.ts say how much of each kind lives in a cell; this file turns that into spots, keeps trees off the ground that the river floods, and lets placement-rules.ts keep all of it apart. */
import { smoothstep } from '../../src/engine/math/smoothstep.ts';
import { gradientNoise3 } from '../../src/engine/world/noise.ts';
import { type BiomeRules, type Candidate, type Placed, sowBiome } from '../../src/engine/world/placement-rules.ts';
import { diceOf } from '../../src/engine/world/sanctuary-plan.ts';
import { type Flat, meandering, type Trail, trailFrom } from '../../src/engine/world/woodland/index.ts';
import { PINE_REACH } from './valley-plants.ts';
import { cellAt, type GuildName, GUILDS, isUnderFalls, type LivedValley, liveValley, spotOf, toRiver, toWater, VALLEY, watersideOf } from './valley-land.ts';

const isDry = ({ wet }: { readonly wet: number }): boolean => wet < 0.97;

export const VALLEY_RULES: BiomeRules = {
  borders: [],
  elements: {
    golden: { room: { stem: 2.2, spread: 9, from: 4, to: 17 }, suits: [isDry] },
    stone: { room: { stem: 1, spread: 1, from: 0, to: 0.8 }, suits: [({ slope }) => slope > 0.3] },
    autumn: { room: { stem: 0.4, spread: 2.5, from: 2.4, to: 9.5 }, suits: [isDry, ({ slope }) => slope < 1.1], keepsFrom: { golden: 1 } },
    conifer: { room: { stem: 0.4, spread: PINE_REACH, from: 1, to: 14 }, suits: [isDry, ({ slope }) => slope < 1.4], keepsFrom: { golden: 1 } },
    red: { room: { stem: 0.9, spread: 1.1, from: 0, to: 1.6 }, suits: [isDry] },
    green: { room: { stem: 0.9, spread: 1.1, from: 0, to: 1.5 }, suits: [isDry] },
    pink: { room: { stem: 0.6, spread: 0.8, from: 0, to: 1.1 }, suits: [isDry] },
    wetStone: { room: { stem: 0.75, spread: 0.75, from: 0, to: 0.6 }, suits: [({ slope }) => slope < 1.4] },
    fern: { room: { stem: 0.2, spread: 0.55, from: 0, to: 0.6 }, suits: [({ slope }) => slope < 1.2], touches: ['wetStone', 'stone'] },
    ivy: { room: { stem: 0.1, spread: 0.6, from: 0, to: 0.8 }, suits: [], touches: ['stone'], needs: { kind: 'stone', within: 1.5 } },
  },
};

const DENSITY: Readonly<Partial<Record<GuildName, readonly [perSquare: number, full: number]>>> = { conifer: [0.3, 1.6], autumn: [0.2, 1.1], red: [0.1, 1.1], green: [0.12, 1.1], pink: [0.14, 1.2] };
export const GOLDEN: Flat = [50, -62];
export const OVERLOOK: Flat = [41, -84];
export const GLADE: Flat = [5, -42];
export const SHORE: Flat = [2, -8];
export const LEDGE: Flat = [VALLEY.bluff[0] - 12, VALLEY.bluff[1] - 22];
export const LOG: readonly [Flat, Flat] = [[-9, -29], [2, -18]];

export interface ValleyPlan {
  readonly lived: LivedValley;
  readonly fields: Readonly<Record<GuildName, Float32Array>>;
  readonly trail: Trail;
  readonly placed: readonly Placed[];
  readonly isOpen: (x: number, z: number, room: number) => boolean;
  readonly toFalls: (x: number, z: number) => number;
}

export function planValley(): ValleyPlan {
  const lived = liveValley();
  const dice = diceOf(VALLEY.seed, 3);
  const [logFrom, logTo] = LOG;
  const trail = trailFrom(meandering({ toward: [0, 1], metres: 34, swing: 0.5, seed: VALLEY.seed + 3 }), [36, -96], 190);
  const ground = (x: number, z: number): Candidate['ground'] => {
    const cell = cellAt(x, z);
    return { slope: lived.slope[cell]!, wet: lived.wet[cell]!, light: lived.sunlit[cell]! };
  };
  const toLog = (x: number, z: number): number => {
    const share = Math.max(0, Math.min(1, ((x - logFrom[0]) * (logTo[0] - logFrom[0]) + (z - logFrom[1]) * (logTo[1] - logFrom[1])) / ((logTo[0] - logFrom[0]) ** 2 + (logTo[1] - logFrom[1]) ** 2)));
    return Math.hypot(x - logFrom[0] - share * (logTo[0] - logFrom[0]), z - logFrom[1] - share * (logTo[1] - logFrom[1]));
  };
  const toFalls = (x: number, z: number): number => Math.max(Math.abs(x - VALLEY.bluff[0]), Math.abs(z - VALLEY.bluff[1]));
  const isOpen = (x: number, z: number, room: number): boolean => toRiver(x, z) > VALLEY.river + room && trail.metresTo(x, z) > 1 + room && toLog(x, z) > 0.9 + room && !isUnderFalls(x, z, room);
  const isHighGround = (x: number, z: number): boolean => toRiver(x, z) > VALLEY.floods + 4 * gradientNoise3(x / 9, 0.5, z / 9, 71) && [OVERLOOK, GLADE, SHORE, LEDGE].every((from) => Math.hypot(x - from[0], z - from[1]) > 13);
  const fields = Object.fromEntries((Object.keys(GUILDS) as GuildName[]).map((guild) => [guild, lived.ecology.livingAt(guild)])) as Record<GuildName, Float32Array>;
  const offered = (kind: string): readonly Candidate[] => {
    if (kind === 'golden') return [{ spot: [GOLDEN[0], 0, GOLDEN[1]], ground: ground(...GOLDEN) }];
    if (kind === 'wetStone' || kind === 'fern') return Array.from({ length: kind === 'fern' ? 60000 : 24000 }, () => 0).flatMap((): Candidate[] => {
      const [x, z] = [VALLEY.bluff[0] - 5 + dice() * 90, VALLEY.bluff[1] - 60 + dice() * 110];
      const { stones, ferns } = watersideOf(x, z);
      const isClear = trail.metresTo(x, z) > 1.8 && toLog(x, z) > 1.8 && (kind === 'wetStone' ? toWater(x, z) > -0.8 : toWater(x, z) > 0.6 && isOpen(x, z, 0.1));
      return isClear && dice() < (kind === 'fern' ? ferns * 0.5 : stones * 0.4) && Math.hypot(x - SHORE[0], z - SHORE[1]) > 5 ? [{ spot: [x, 0, z], ground: ground(x, z), size: kind === 'fern' ? 0.7 + 0.8 * dice() : 0.35 + 1.1 * dice() ** 2.5 }] : [];
    });
    const cells = Array.from({ length: VALLEY.side ** 2 }, (_, cell) => cell);
    if (kind === 'stone' || kind === 'ivy') return cells.flatMap((cell): Candidate[] => {
      const [x, z] = [spotOf(cell)[0] + dice() * 2, spotOf(cell)[1] + dice() * 2];
      return toFalls(x, z) > 30 && dice() < (kind === 'ivy' ? 1 : smoothstep(0.45, 1.3, lived.slope[cell]!) * 0.3) && isOpen(x, z, 1) ? [{ spot: [x, 0, z], ground: ground(x, z), size: 0.6 + 0.9 * dice() }] : [];
    });
    const [perSquare, full] = DENSITY[kind as GuildName]!;
    const [least, most] = kind === 'conifer' || kind === 'autumn' ? [0.62, 1.2] : [0.7, 1.35];
    return cells.flatMap((cell) => Array.from({ length: Math.ceil(perSquare * VALLEY.metres ** 2) + 1 }, () => 0).flatMap((): Candidate[] => {
      const own = fields[kind as GuildName][cell]!;
      const rival = kind === 'conifer' ? fields.autumn[cell]! * 0.6 : kind === 'autumn' ? fields.conifer[cell]! : 0;
      const share = Math.min(1, own / full) * (own / Math.max(own + rival, 1e-6)) ** (rival > 0 ? 1.5 : 0);
      const [x, z] = [spotOf(cell)[0] + (dice() - 0.5) * VALLEY.metres, spotOf(cell)[1] + (dice() - 0.5) * VALLEY.metres];
      const isTree = kind === 'conifer' || kind === 'autumn';
      return dice() < share && isOpen(x, z, 0.8) && (!isTree || (isHighGround(x, z) && dice() < watersideOf(x, z).trees)) ? [{ spot: [x, 0, z], ground: ground(x, z), size: least + (most - least) * dice() * (0.5 + 0.5 * share) }] : [];
    }));
  };
  const placed = sowBiome(VALLEY_RULES, offered);
  return { lived, fields, trail, placed, isOpen, toFalls };
}
