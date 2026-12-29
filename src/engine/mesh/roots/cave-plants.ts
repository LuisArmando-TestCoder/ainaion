/** @central The ferns and broad leaves of the rift floor and the deep caves. They are the plants of the jungle above, smaller, sown where day comes down or water keeps the ground damp, in stands that thin out into the dark. Each claims its own room among the fallen rocks and the other plants. They fill the same rows as the jungle, so one drawer draws both. */
import { diceOf } from '../../world/dice.ts';
import { JUNGLE, type JungleKind } from '../../world/roots/jungle.ts';
import type { Placed } from '../../world/placement-rules.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import type { Strewn } from '../strewn/mesh-spots.ts';
import type { StandingPlant } from '../strewn/plant-stands.ts';
import { JUNGLE_ROW_FLOATS, type Jungle, type JungleRun, LEVEL_GROUND } from './jungle-sown.ts';

export type CavePlant = Extract<JungleKind, 'fern' | 'parasol' | 'funnel' | 'spike'>;

export const CAVE_PLANTS = {
  square: 24,
  stands: { metres: 8, from: -0.1, to: 0.4, noise: 2203 },
  sown: {
    fern: { perSquare: 0.16, level: 0.5, seed: 2207, sizes: [0.16, 0.5], stands: 1 },
    parasol: { perSquare: 0.06, level: 0.6, seed: 2213, sizes: [0.25, 0.6], stands: 0.4 },
    funnel: { perSquare: 0.025, level: 0.35, seed: 2221, sizes: [0.3, 0.6], stands: 0.7 },
    spike: { perSquare: 0.17, level: 0.45, seed: 2237, sizes: [0.35, 0.95], stands: 0.15 },
  } satisfies Record<CavePlant, Strewn & StandingPlant>,
} as const;

const P = CAVE_PLANTS;

const isCavePlant = (kind: string): kind is CavePlant => kind in P.sown;

export function withCavePlants({ rows, runs, trunks, lays }: Jungle, placed: readonly Placed[]): Jungle {
  const dice = diceOf(P.stands.noise, 9);
  const groups = new Map<string, number[][]>();
  for (const { kind, spot, size } of placed) {
    if (!isCavePlant(kind)) continue;
    const { seen, yields } = JUNGLE[kind];
    const key = [kind, ...spot.map((place) => Math.floor(place / P.square))].join();
    const row = [...spot, dice() * 2 * Math.PI, size, dice(), dice(), seen, 0, 0, 0, yields ? 1 : -1, ...LEVEL_GROUND];
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  let first = runs.reduce((sum, { count }) => sum + count, 0);
  const added = [...groups].map(([key, group]): JungleRun => {
    const centre = [0, 1, 2].map((axis) => group.reduce((sum, row) => sum + row[axis]!, 0) / group.length) as unknown as Spot;
    const run = { kind: key.split(',')[0] as JungleKind, form: 0, centre, first, count: group.length };
    first += group.length;
    return run;
  });
  const all = new Float32Array(Math.max(1, first) * JUNGLE_ROW_FLOATS);
  all.set(rows);
  [...groups.values()].flat().forEach((row, index) => all.set(row, ((added[0]?.first ?? 0) + index) * JUNGLE_ROW_FLOATS));
  return { rows: all, runs: [...runs, ...added], trunks, lays };
}
