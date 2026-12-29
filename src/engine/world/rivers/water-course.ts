/** @central Running water in a land that is no planet: a cave or the floor of a rift, measured in its own metres. It holds the plan that directs the one river simulator there, runs it the first time anybody asks unless it `take`s a net that another thread has already found, and answers for every spot. `bed` cuts the ground for the water, `toBank` tells how far the water is, and `waterAt` how high, how deep and how fast it is and where it runs. Water that lies still, a lake or a pool, is part of the same answer, because rivers end in it. The ground of the plan is the dry ground, before any water has cut it. A pool with a `spill` runs on over its lip and falls out of this land. `stoneLeft` is asked after every other shape of the stone: it leaves none where the river runs nor a little above it. */
import { hurried, type Patient } from '../../math/patience.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import type { Vec3 } from '../../math/vec3.ts';
import type { Flat } from '../woodland/stream.ts';
import type { NetPlan } from './country.ts';
import type { RunningWater } from './falling.ts';
import { type LineIndex, lineIndexOf, type NearLine } from './line-index.ts';
import { bedAcross, FIELD, linePointsOf, type RiverBanks, shapedBy } from './river-bed.ts';
import { growRiversPatiently, type RiverManner, type RiverNet } from './river-net.ts';

export interface StillWater {
  readonly level: number;
  readonly deep: number;
  readonly shelves: number;
  readonly slope: number;
  readonly takesIn: number;
  readonly speed: number;
  readonly past: (x: number, z: number) => number;
}

export interface Spring {
  readonly at: Flat;
  readonly from: number;
  readonly pushes?: Flat;
  readonly carries?: number;
}

export interface Spill {
  readonly net: NetPlan;
  readonly from: Flat;
  readonly lip: Flat;
  readonly carries: number;
  readonly isOpen: (at: Flat) => boolean;
}

export interface CoursePlan {
  readonly name: string;
  readonly net: NetPlan;
  readonly seed: number;
  readonly manner: RiverManner;
  readonly banks: RiverBanks;
  readonly dry: (x: number, z: number) => number;
  readonly isOpen: (at: Flat) => boolean;
  readonly harder: (at: Flat) => number;
  readonly springs: () => readonly Spring[];
  readonly still: StillWater;
  readonly spill?: Spill;
}

export interface Trickle {
  readonly lip: readonly [x: number, y: number, z: number];
  readonly foot: readonly [x: number, y: number, z: number];
  readonly half?: number;
}

export interface WaterThere {
  readonly toBank: number;
  readonly level: number;
  readonly deep: number;
  readonly speed: number;
  readonly along: Flat;
}

export interface WaterCourse {
  readonly plan: CoursePlan;
  readonly layPatiently: () => Patient<unknown>;
  readonly isLaid: () => boolean;
  readonly take: (net: RiverNet) => void;
  readonly net: () => RiverNet;
  readonly trickles: () => readonly Trickle[];
  readonly toBank: (x: number, z: number) => number;
  readonly waterAt: (x: number, z: number) => WaterThere | undefined;
  readonly bed: (floor: number, x: number, z: number) => number;
  readonly stoneLeft: (x: number, y: number, z: number) => number;
}

interface Laid {
  readonly net: RiverNet;
  readonly index: LineIndex;
}

const STILL_WAY: Flat = [0, 1];

export const CARVES = { over: 2.6, steep: 0.8, foams: 7, lands: { white: 0.82, wide: 1.45, deep: 1.4 } } as const;

export const runningIn = ({ isLaid, net, trickles }: WaterCourse, worldOf: (local: Vec3) => Vec3): RunningWater => ({
  net: () => (isLaid() ? net() : undefined),
  pours: trickles,
  placeOf: ({ at: [x, z], level }) => worldOf([x, level, z]),
});

function stillBed({ level, deep, shelves, slope }: StillWater, past: number): number {
  return past >= 0 ? level + past * slope : level - deep * smoothstep(0, shelves, -past);
}

const metresFrom = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.hypot(ax - bx, az - bz);

type Line = RiverNet['lines'][number];

const pouredHalf = ({ grows }: RiverManner, carries: number): number => grows.half * Math.sqrt(carries);

function beatenOutAtHead(line: Line, half: number): Line {
  const { foams, lands } = CARVES;
  return line.map((point) => {
    const beaten = 1 - smoothstep(0, foams, metresFrom(point.at, line[0]!.at));
    return { ...point, white: Math.max(point.white, lands.white * beaten), half: Math.max(point.half, half * lands.wide * beaten), deep: Math.max(point.deep, point.deep * (1 + (lands.deep - 1) * beaten)) };
  });
}

const overLip = (line: Line, lip: Flat, half: number): Line => {
  const last = line.at(-1)!;
  return [...line.slice(0, -1), { ...last, leaves: 0 }, { ...last, at: lip, half, leaves: 0 }];
};

export function createWaterCourse(plan: CoursePlan): WaterCourse {
  const { still, banks, dry } = plan;
  let laid: Laid | undefined;
  function* layPatiently(): Patient<Laid> {
    if (laid) return laid;
    const springs = plan.springs();
    const springAt = (at: Flat): Spring | undefined => springs.find((spring) => metresFrom(spring.at, at) < plan.net.step);
    const grown = yield* growRiversPatiently({
      carries: (at) => springAt(at)?.carries ?? 1,
      country: plan.net,
      seed: plan.seed,
      manner: plan.manner,
      heightAt: ([x, z]) => dry(x, z),
      isOpen: plan.isOpen,
      harder: plan.harder,
      springs: springs.map(({ at }) => at),
      stillAt: ([x, z]) => (still.past(x, z) < 0 ? still.level : undefined),
      restsAt: ([x, z]) => (still.past(x, z) < -still.takesIn ? still.level : undefined),
    });
    const lines = [...grown.lines.map((line) => {
      const carries = springAt(line[0]!.at)?.carries;
      return carries === undefined ? line : beatenOutAtHead(line, pouredHalf(plan.manner, carries));
    }), ...(yield* spiltPatiently())];
    laid = laidFrom({ ...grown, lines });
    return laid;
  }
  function* spiltPatiently(): Patient<RiverNet['lines']> {
    if (!plan.spill) return [];
    const { net: country, from, lip, carries, isOpen } = plan.spill;
    const manner: RiverManner = { ...plan.manner, most: 1, mouth: { ...plan.manner.mouth, over: 0.01, widens: 0, leavesOver: 0.01, calms: 0 } };
    const { lines } = yield* growRiversPatiently({ country, manner, isOpen, seed: plan.seed, heightAt: ([x, z]) => dry(x, z), startsUnder: still.level, carries: () => carries, springs: [from], restsAt: (at) => (metresFrom(at, lip) < country.step * 0.6 ? dry(...lip) - manner.cuts : undefined) });
    return lines.map((line) => overLip(line, lip, pouredHalf(manner, carries)));
  }
  const laidFrom = (net: RiverNet): Laid => ({ net, index: lineIndexOf('River', net.lines.map((line) => linePointsOf(line, banks)), banks.reach, (point) => point[FIELD.half], { takenOff: FIELD.half, means: [FIELD.level, FIELD.walled] }) });
  const now = (): Laid => laid ?? hurried(layPatiently());
  const nearTo = (x: number, z: number): NearLine | undefined => now().index.near(x, z);

  return {
    plan,
    layPatiently,
    isLaid: () => laid !== undefined,
    take: (net) => {
      laid ??= laidFrom(net);
    },
    net: () => now().net,
    trickles: () => {
      const { lines } = now().net;
      return plan.springs().flatMap(({ at, from, pushes = [0, 0], carries }): Trickle[] => {
        const line = lines.find(([first]) => metresFrom(first!.at, at) < plan.net.step);
        if (!line) return [];
        const { at: [x, z], level } = line[0]!;
        const [overX, overZ] = carries === undefined ? [x, z] : at;
        return [{ lip: [overX - pushes[0], from, overZ - pushes[1]], foot: [x, level, z], ...(carries === undefined ? {} : { half: pouredHalf(plan.manner, carries) }) }];
      });
    },
    toBank: (x, z) => Math.min(still.past(x, z), nearTo(x, z)?.metres ?? Infinity),
    waterAt: (x, z) => {
      const past = still.past(x, z);
      const near = nearTo(x, z);
      if (near && (near.metres < past || (near.metres < 0 && near.at[FIELD.level] > still.level))) return { toBank: near.metres, level: near.at[FIELD.level], deep: bedAcross(near, banks), speed: near.at[FIELD.speed], along: near.along };
      return past < banks.reach ? { toBank: past, level: still.level, deep: still.level - stillBed(still, past), speed: still.speed, along: near?.along ?? STILL_WAY } : undefined;
    },
    stoneLeft: (x, y, z) => {
      const near = nearTo(x, z);
      if (!near || near.metres > banks.shelf + CARVES.over) return Infinity;
      const level = near.at[FIELD.level];
      return Math.max(shapedBy(banks, level, near) - y, y - level - CARVES.over, (near.metres - banks.shelf) * CARVES.steep);
    },
    bed: (floor, x, z) => {
      const near = nearTo(x, z);
      const cut = near ? shapedBy(banks, floor, near) : floor;
      const past = still.past(x, z);
      return past > banks.reach ? cut : Math.min(cut, stillBed(still, past));
    },
  };
}
