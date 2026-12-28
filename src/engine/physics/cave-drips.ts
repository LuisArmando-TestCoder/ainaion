/** @central The drops that fall from the roofs of the caves. Every cave has a few wet places in its roof, more over its water than over its floor, and how many follows from dripsPerSecond of its climate. A drop swells at the roof, lets go, falls as things fall, and lands at one moment in one place: that moment is its sound, and on water its ring. Nothing falls in the white rooms, and near their border drops fall silent by degrees. Only drops near the being are followed. */
import { GRAVITY } from '../gravity/pull.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { caveFloorAt, caveRoofAt, type CaveFloor } from '../world/cave/cave-floor.ts';
import { CAVE_CLIMATES } from '../world/cave/cave-look.ts';
import { type CavePlan, lookOf, metresToAxis, type Spot, spotIn } from '../world/cave/cave-plan.ts';
import { cavePools } from '../world/cave/cave-view.ts';
import { diceOf } from '../world/sanctuary-plan.ts';

export const CAVE_DRIPS = {
  seed: 4117,
  everySeconds: [3.5, 9],
  overWater: 0.75,
  withinPool: 0.72,
  withinRoom: 0.7,
  tries: 12,
  leastFall: 2.5,
  swells: 1.1,
  hangs: 0.03,
  gravity: GRAVITY,
  follows: 38,
  strength: [0.45, 1],
  quietFrom: 16,
  mostShown: 32,
  streakSeconds: 0.028,
  longestStep: 0.25,
} as const;

export const DRIP_FLOATS = 4;

export interface Landing {
  readonly at: Spot;
  readonly strength: number;
  readonly waterDepth: number;
}

export interface FallingDrops {
  readonly rows: Float32Array;
  readonly count: number;
}

export interface CaveDrips {
  readonly step: (being: Spot, seconds: number) => readonly Landing[];
  readonly falling: (sinceStep: number) => FallingDrops;
}

interface DripSite {
  readonly roof: Spot;
  readonly lands: number;
  readonly fallsFor: number;
  readonly waterDepth: number;
  readonly loudness: number;
  landsIn: number;
}

function sitesIn(plan: CavePlan, floor: CaveFloor, dice: () => number): DripSite[] {
  const [soonest, latest] = CAVE_DRIPS.everySeconds;
  const pools = cavePools(plan);
  return plan.places.flatMap((place): DripSite[] => {
    const look = lookOf(place);
    if (!look) return [];
    const { long, radius } = place;
    const count = Math.round((CAVE_CLIMATES[look.climate].dripsPerSecond * (soonest + latest)) / 2);
    const own = pools.filter(({ at }) => metresToAxis(place, at[0], at[2]) < radius);
    return Array.from({ length: count }, (_, index): DripSite[] => {
      const pool = own.length > 0 && index < count * CAVE_DRIPS.overWater ? own[index % own.length] : undefined;
      for (let attempt = 0; attempt < CAVE_DRIPS.tries; attempt++) {
        const [turn, metres] = [dice() * 2 * Math.PI, (pool ? pool.radius * CAVE_DRIPS.withinPool : radius * CAVE_DRIPS.withinRoom) * Math.sqrt(dice())];
        const [aside, forth] = [Math.cos(turn) * metres, Math.sin(turn) * metres];
        const [x, , z] = pool ? [pool.at[0] + aside, 0, pool.at[2] + forth] : spotIn(place, forth + (dice() * 2 - 1) * long, aside);
        const [low, roof] = [caveFloorAt(floor, x, z), caveRoofAt(floor, x, z)];
        if (low === undefined || roof === undefined) continue;
        const water = own.find(({ at, radius: wide }) => Math.hypot(at[0] - x, at[2] - z) < wide && low < at[1])?.at[1];
        const lands = water ?? low;
        if (roof - lands < CAVE_DRIPS.leastFall) continue;
        return [{ roof: [x, roof, z], lands, fallsFor: Math.sqrt((2 * (roof - lands)) / CAVE_DRIPS.gravity), waterDepth: lands - low, loudness: 1 - smoothstep(plan.gallery[2] - CAVE_DRIPS.quietFrom, plan.gallery[2], z), landsIn: latest * dice() }];
      }
      return [];
    }).flat();
  });
}

export function createCaveDrips(plan: CavePlan, floor: CaveFloor): CaveDrips {
  const dice = diceOf(CAVE_DRIPS.seed, 1);
  const sites = sitesIn(plan, floor, dice);
  const [soonest, latest] = CAVE_DRIPS.everySeconds;
  const [softest, hardest] = CAVE_DRIPS.strength;
  const isNear = ({ roof }: DripSite, being: Spot): boolean => Math.hypot(roof[0] - being[0], roof[2] - being[2]) < CAVE_DRIPS.follows;
  let near: readonly DripSite[] = [];
  return {
    step: (being, seconds) => {
      const passed = Math.min(seconds, CAVE_DRIPS.longestStep);
      near = sites.filter((site) => isNear(site, being));
      return near.flatMap((site): Landing[] => {
        site.landsIn -= passed;
        if (site.landsIn > 0) return [];
        site.landsIn += Math.max(soonest, site.fallsFor + CAVE_DRIPS.swells) + (latest - soonest) * dice();
        const [x, , z] = site.roof;
        return [{ at: [x, site.lands, z], strength: (softest + (hardest - softest) * dice()) * site.loudness, waterDepth: site.waterDepth }];
      });
    },
    falling: (sinceStep) => {
      const rows = new Float32Array(CAVE_DRIPS.mostShown * DRIP_FLOATS);
      let shown = 0;
      for (const { roof, lands, fallsFor, landsIn } of near) {
        const fallen = fallsFor - landsIn + sinceStep;
        if (fallen < -CAVE_DRIPS.swells || shown === CAVE_DRIPS.mostShown) continue;
        const speed = CAVE_DRIPS.gravity * Math.max(0, fallen);
        const height = fallen <= 0 ? roof[1] - CAVE_DRIPS.hangs : Math.max(lands, roof[1] - (speed * fallen) / 2);
        rows.set([roof[0], height, roof[2], fallen <= 0 ? fallen / CAVE_DRIPS.swells : 1 + speed * CAVE_DRIPS.streakSeconds], shown++ * DRIP_FLOATS);
      }
      return { rows, count: shown };
    },
  };
}
