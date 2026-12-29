/** @central Running water in a land that is no planet: a cave or the floor of a rift, measured in its own metres. It holds the plan that directs the one river simulator there, runs it the first time anybody asks unless it `take`s a net that another thread has already found, and answers for every spot. `bed` cuts the ground for the water, `toBank` tells how far the water is, and `waterAt` how high, how deep and how fast it is and where it runs. Water that lies still, a lake or a pool, is part of the same answer, because rivers end in it. The ground of the plan is the dry ground, before any water has cut it. */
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
  readonly speed: number;
  readonly past: (x: number, z: number) => number;
}

export interface Spring {
  readonly at: Flat;
  readonly from: number;
  readonly pushes?: Flat;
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
}

export interface Trickle {
  readonly lip: readonly [x: number, y: number, z: number];
  readonly foot: readonly [x: number, y: number, z: number];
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
}

interface Laid {
  readonly net: RiverNet;
  readonly index: LineIndex;
}

const STILL_WAY: Flat = [0, 1];

export const runningIn = ({ isLaid, net }: WaterCourse, worldOf: (local: Vec3) => Vec3): RunningWater => ({
  net: () => (isLaid() ? net() : undefined),
  placeOf: ({ at: [x, z], level }) => worldOf([x, level, z]),
});

function stillBed({ level, deep, shelves, slope }: StillWater, past: number): number {
  return past >= 0 ? level + past * slope : level - deep * smoothstep(0, shelves, -past);
}

export function createWaterCourse(plan: CoursePlan): WaterCourse {
  const { still, banks, dry } = plan;
  let laid: Laid | undefined;
  function* layPatiently(): Patient<Laid> {
    if (laid) return laid;
    const net = yield* growRiversPatiently({
      country: plan.net,
      seed: plan.seed,
      manner: plan.manner,
      heightAt: ([x, z]) => dry(x, z),
      isOpen: plan.isOpen,
      harder: plan.harder,
      springs: plan.springs().map(({ at }) => at),
      restsAt: ([x, z]) => (still.past(x, z) < 0 ? still.level : undefined),
    });
    laid = laidFrom(net);
    return laid;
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
      return plan.springs().flatMap(({ at, from, pushes = [0, 0] }): Trickle[] => {
        const line = lines.find(([first]) => Math.hypot(first!.at[0] - at[0], first!.at[1] - at[1]) < plan.net.step);
        if (!line) return [];
        const { at: [x, z], level } = line[0]!;
        return [{ lip: [x - pushes[0], from, z - pushes[1]], foot: [x, level, z] }];
      });
    },
    toBank: (x, z) => Math.min(still.past(x, z), nearTo(x, z)?.metres ?? Infinity),
    waterAt: (x, z) => {
      const past = still.past(x, z);
      const near = nearTo(x, z);
      if (near && (near.metres < past || (near.metres < 0 && near.at[FIELD.level] > still.level))) return { toBank: near.metres, level: near.at[FIELD.level], deep: bedAcross(near, banks), speed: near.at[FIELD.speed], along: near.along };
      return past < banks.reach ? { toBank: past, level: still.level, deep: still.level - stillBed(still, past), speed: still.speed, along: near?.along ?? STILL_WAY } : undefined;
    },
    bed: (floor, x, z) => {
      const near = nearTo(x, z);
      const cut = near ? shapedBy(banks, floor, near) : floor;
      const past = still.past(x, z);
      return past > banks.reach ? cut : Math.min(cut, stillBed(still, past));
    },
  };
}
