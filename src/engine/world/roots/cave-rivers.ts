/** @central The running water under the plateau. Nobody drew its rivers: this file directs them and the river simulator finds them. It says where the roof drips, which ground is open, that a river had better leave the trail alone, and in which still water it ends. In the great cave and the far caves two brooks gather out of dripping roofs, one that comes down the great slope in the west and through the gallery of glowworms, one that comes out of the great cave through the gate, and both run into the lake round the tree of light. On the floor of the rift the water that seeps out of the walls runs down to one stream and rests in the pool where the way down ends. From there it spills through the wide hole and falls into the great cave, where the river of the caves takes it up. */
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import type { Flat } from '../woodland/stream.ts';
import type { RiverBanks } from '../rivers/river-bed.ts';
import type { RiverManner } from '../rivers/river-net.ts';
import { RIVERS } from '../rivers/river-net.ts';
import { createWaterCourse, type Spring, type StillWater, type WaterCourse } from '../rivers/water-course.ts';
import { FAR_CAVE, farDryFloor, farRoof, openInFar, toFarTrail } from './far-cave.ts';
import { intoWall } from './gorge.ts';
import { GREAT_CAVE, greatAir, greatDryFloor, greatRoof, passageAt } from './great-cave.ts';
import { floorUnder, planRoots, type Spot } from './root-plan.ts';

export const FAR_LAKE = { level: -265.2, deep: 1.05, at: [-28, -150], reach: 39, frays: 7, fraysOver: 26, islet: 11.5 } as const;

export const LAKE_BERTH = { toward: [0.86, 0.5], ashore: 0.7, step: 0.25, bare: 2.3 } as const;

export const RIFT_POOL = { level: -148.4, deep: 0.95, at: [4, 26], reach: [16.5, 23] } as const;

export const BROOK_BANKS = {
  reach: 16,
  bank: { rises: 0.3, over: 1.6, sharesOver: 0.4 },
  blends: { from: 2.5, perMetre: 1.6, most: 12, byWalls: 0.6, fallsWithin: 8 },
  round: 1.2,
  fallSteps: 4,
  hop: 1.5,
  shelf: 1.1,
  spare: 0.22,
} as const satisfies RiverBanks;

export const BROOKS = {
  ...RIVERS,
  most: 24,
  climbs: 14,
  joinsCloser: 9,
  pointMetres: 2.5,
  leastFall: 0.3,
  smooths: 12,
  swings: { waves: [{ metres: 46, by: 6 }, { metres: 19, by: 2.4 }], calmOver: 0.3, steepKeeps: 0.75, startsAfter: 8, climbs: 0.8, halvings: 5 },
  spring: { half: 1.05, deep: 0.34 },
  wells: { half: 0.6, deep: 0.8, over: 10 },
  grows: { half: 1.1, deep: 0.34, over: 1, joined: 0 },
  varies: { half: 0.2, deep: 0.3, metres: 17 },
  flow: { gentle: 0.55, steep: 3, least: 0.3, most: 3.2 },
  cuts: 0.45,
  channel: { deep: 0, metres: 330, opens: [1, 2], startsAfter: [60, 220], endsBefore: [60, 260] },
  meets: { still: 0.012, river: 0.35, over: 60, beyond: 1.5 },
  joints: { slants: 0.7, bendsOver: 10, enters: [0.8, 0.6], slopes: 0.06, steepens: 0.025, narrows: 0.75, widens: 0.35, before: 2.5, after: 18 },
  gathers: { joins: 1, perMetre: 0.02, widens: 0.5, deepens: 0.18, over: 3 },
  mouth: { over: 30, widens: 0.5, deep: 0.6, leavesOver: 9, joinsOver: 5, calms: 1, speed: 0.1 },
  falls: { from: 1.4, tallest: [1.5, 20], rarer: 1.9, spreads: 0.15, within: 5, goesOn: 0.3, leaps: { least: 0.8, perMetre: 0.75, most: 6 }, hops: BROOK_BANKS.hop, rapidFrom: 0.04, rapidFull: 0.25 },
  pool: { metres: 6, varies: [0.6, 6], digs: 6, clearOfFoot: 1, widens: 0.5, deepens: 0.4 },
  troop: { troop: 4, rounds: 3 },
} as const satisfies RiverManner;

export const CAVE_SPRINGS = {
  seed: 77,
  net: { middle: [-176, -6], half: 460, step: 5 },
  drips: [[-355, 350], [9, 306], [-363, 312], [-364, 278], [-363, 232], [-374, 144], [-362, 104], [-17, 284], [18, 262], [62, 212], [22, 236], [-30, 122], [18, 34], [-38, -58], [-240, -272], [22, -196], [-262, -262]],
  opens: 0.8,
  gate: 78,
  clearOfPillars: 1.5,
  trail: { half: 18, harder: 4, keptOnSlope: 7, climb: { westOf: -200, from: 40 } },
  inRock: 2,
} as const;

export const RIFT_SPRINGS = {
  seed: 78,
  net: { middle: [0, -140], half: 190, step: 5 },
  seeps: [[-6, -316], [-104, -262], [98, -214], [-106, -148], [104, -96], [-98, -52], [96, 8]],
  high: 24,
  pushes: 5,
  offWalls: 6,
  roots: [{ at: [0, -20], radius: 30 }],
  ends: [-326, 52],
  speed: 0.12,
  spill: { net: { middle: [0, 72], half: 40, step: 2.5 }, from: [2.5, 37], lip: [7.5, 109.5], lands: [0.5, 5], carries: 3, along: { half: 3.5, from: 88 }, holeUnder: 2, underRoots: 5, asideRoots: 1.5 },
} as const;

const C = CAVE_SPRINGS;
const R = RIFT_SPRINGS;

export function pastLake(x: number, z: number): number {
  const { at, reach, frays, fraysOver, islet } = FAR_LAKE;
  const metres = Math.hypot(x - at[0], z - at[1]);
  if (metres > reach + frays + BROOK_BANKS.reach * 2) return metres - reach - frays;
  return Math.max(metres - reach - frays * gradientNoise3(x / fraysOver, 0.5, z / fraysOver, 947), islet - metres);
}

function pastPool(x: number, z: number): number {
  const { at, reach: [wide, long] } = RIFT_POOL;
  return (Math.hypot((x - at[0]) / wide, (z - at[1]) / long) - 1) * wide;
}

const LAKE: StillWater = { level: FAR_LAKE.level, deep: FAR_LAKE.deep, shelves: 4.5, slope: 0.42, takesIn: 9.5, speed: 0.08, past: pastLake };
const POOL: StillWater = { level: RIFT_POOL.level, deep: RIFT_POOL.deep, shelves: 4.5, slope: 0.42, takesIn: 9.5, speed: R.speed, past: pastPool };

const isBeforeGate = (z: number): boolean => z > C.gate;
const isInGreat = (x: number, z: number): boolean => isBeforeGate(z) && x > GREAT_CAVE.box.min[0];
const isOnClimb = (x: number, z: number): boolean => x < C.trail.climb.westOf && z > C.trail.climb.from;
const clearOf = (pillars: readonly { readonly at: Flat; readonly girth: number }[], [x, z]: Flat): boolean => pillars.every(({ at, girth }) => Math.hypot(x - at[0], z - at[1]) > girth + C.clearOfPillars);

function isCaveOpen([x, z]: Flat): boolean {
  if (isInGreat(x, z) && z < GREAT_CAVE.box.max[2]) {
    const { x: middle, half } = passageAt(z);
    return Math.abs(x - middle) < half * C.opens && clearOf(GREAT_CAVE.pillars, [x, z]);
  }
  return openInFar(x, z) < C.opens && clearOf(FAR_CAVE.boulders, [x, z]) && (!isOnClimb(x, z) || toFarTrail(x, z) > C.trail.keptOnSlope);
}

const toTrail = ([x, z]: Flat): number => (isInGreat(x, z) ? Math.abs(x - passageAt(z).x) : toFarTrail(x, z));
const caveRoof = (x: number, z: number): number | undefined => (isInGreat(x, z) ? greatRoof(x, z)?.top : farRoof(x, z));

const spilt = (): Spring => {
  const { lip: [x, z], lands, carries } = R.spill;
  return { at: [x + lands[0], z + lands[1]], from: floorUnder(x, z) - BROOKS.cuts, pushes: lands, carries };
};

function isSpillOpen([x, z]: Flat): boolean {
  const { lip, along, holeUnder, underRoots, asideRoots } = R.spill;
  const floor = floorUnder(x, z);
  if (Math.abs(x - lip[0]) < along.half && z > along.from && z < lip[1] + 1) return true;
  if (greatAir(x, floor - holeUnder, z) > -asideRoots) return false;
  return planRoots().way.points.every(({ at, girth }) => at[1] - girth > floor + underRoots || Math.hypot(x - at[0], z - at[2]) > girth + asideRoots);
}

export const CAVE_RIVER: WaterCourse = createWaterCourse({
  name: 'the river of the caves',
  net: C.net,
  seed: C.seed,
  manner: BROOKS,
  banks: BROOK_BANKS,
  dry: (x, z) => (isInGreat(x, z) ? greatDryFloor(x, z) : farDryFloor(x, z)),
  isOpen: isCaveOpen,
  harder: (at) => 1 + C.trail.harder * (1 - smoothstep(0, C.trail.half, toTrail(at))),
  springs: () => [...C.drips.flatMap(([x, z]): Spring[] => {
    const roof = caveRoof(x, z);
    return roof === undefined ? [] : [{ at: [x, z], from: roof + C.inRock }];
  }), spilt()],
  still: LAKE,
});

export const RIFT_RIVER: WaterCourse = createWaterCourse({
  name: 'the stream of the rift',
  net: R.net,
  seed: R.seed,
  manner: BROOKS,
  banks: BROOK_BANKS,
  dry: floorUnder,
  isOpen: ([x, z]) => z > R.ends[0] && z < R.ends[1] && intoWall(x, floorUnder(x, z) + 2, z) < -R.offWalls && R.roots.every(({ at, radius }) => Math.hypot(x - at[0], z - at[1]) > radius),
  harder: () => 1,
  springs: () => R.seeps.map(([x, z]): Spring => ({ at: [x, z], from: floorUnder(x, z) + R.high, pushes: [-Math.sign(x) * R.pushes * Math.min(1, Math.abs(x) / 60), 0] })),
  still: POOL,
  spill: { ...R.spill, isOpen: isSpillOpen },
});

export const underCaveRiver = (floor: number, x: number, z: number): number => CAVE_RIVER.bed(floor, x, z);

export const isUnder = (course: WaterCourse, [x, y, z]: Spot): boolean => {
  const water = course.waterAt(x, z);
  return water !== undefined && water.toBank < BROOK_BANKS.shelf && y < water.level + 0.12 && y > water.level - 3;
};

export const lakeBerthAt = (metres: number): Flat => [FAR_LAKE.at[0] + LAKE_BERTH.toward[0] * metres, FAR_LAKE.at[1] + LAKE_BERTH.toward[1] * metres];

export function lakeBerthOut(): number {
  let metres: number = FAR_LAKE.reach / 2;
  while (pastLake(...lakeBerthAt(metres)) < LAKE_BERTH.ashore) metres += LAKE_BERTH.step;
  return metres;
}
