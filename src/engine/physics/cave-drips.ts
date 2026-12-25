/** @central The drops that fall from the roofs of the caves. Every chamber has a few wet places in its roof, more over its pool than over its floor, and how many follows from dripsPerSecond of its climate. A drop swells at the roof, lets go, falls as things fall, and lands at one moment in one place: that moment is its sound, and on water its ring. Nothing falls in the white rooms, and near their border drops fall silent by degrees. Only drops near the being are followed. */
import { smoothstep } from '../math/smoothstep.ts';
import { caveFloorAt, caveRoofAt, type CaveFloor } from '../world/cave/cave-floor.ts';
import { CAVE_CLIMATES, CHAMBERS } from '../world/cave/cave-look.ts';
import type { CavePlan, Spot } from '../world/cave/cave-plan.ts';
import { CAVE_ROCK } from '../world/cave/cave-shape.ts';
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
  gravity: 9.8,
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
  return plan.places.flatMap(({ at, chamber, radius }): DripSite[] => {
    if (chamber === undefined) return [];
    const { climate, pool } = CHAMBERS[chamber]!;
    const count = Math.round((CAVE_CLIMATES[climate].dripsPerSecond * (soonest + latest)) / 2);
    const water = at[1] - CAVE_ROCK.waterBelowFloor;
    return Array.from({ length: count }, (_, index): DripSite[] => {
      const isOverWater = pool > 0 && index < count * CAVE_DRIPS.overWater;
      const reach = isOverWater ? pool * CAVE_DRIPS.withinPool : radius * CAVE_DRIPS.withinRoom;
      for (let attempt = 0; attempt < CAVE_DRIPS.tries; attempt++) {
        const [turn, metres] = [dice() * 2 * Math.PI, reach * Math.sqrt(dice())];
        const [x, z] = [at[0] + Math.cos(turn) * metres, at[2] + Math.sin(turn) * metres];
        const [low, roof] = [caveFloorAt(floor, x, z), caveRoofAt(floor, x, z)];
        if (low === undefined || roof === undefined) continue;
        const isWet = pool > 0 && metres < pool && low < water;
        const lands = isWet ? water : low;
        if (roof - lands < CAVE_DRIPS.leastFall) continue;
        return [{ roof: [x, roof, z], lands, fallsFor: Math.sqrt((2 * (roof - lands)) / CAVE_DRIPS.gravity), waterDepth: water - low, loudness: 1 - smoothstep(plan.gallery[2] - CAVE_DRIPS.quietFrom, plan.gallery[2], z), landsIn: latest * dice() }];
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
