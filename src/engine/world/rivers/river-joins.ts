/** @central How two rivers become one. Rivers are found one by one, and each later one only finds its way to the middle of an earlier one; this file makes a meeting of that, for every net of rivers wherever it lies. The side river bends downstream before it arrives and widens at its mouth. It comes down to the other water over a slope and lies level with it from the bank on, and there it takes on its depth and its current. The river that takes it in is wider from the meeting on and slowly goes back to its own width. `coveredBy` says how far inside another river a place lies, 0 at its edge and 1 well within: whoever draws lets the side river go only where the other water already covers it, so no dry bed ever shows between the two. */
import { distanceBetween, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import type { Flat } from '../woodland/stream.ts';
import type { RiverManner, RiverNet, RiverPoint } from './river-net.ts';

type Line = readonly RiverPoint[];

export interface Joint {
  readonly into: number;
  readonly index: number;
}

export interface OtherWater {
  readonly at: Vec3;
  readonly half: number;
}

const LEAP = 1;
const ON_THE_LINE = 0.01;
export const COVERED = { over: 0.7 } as const;

const apart = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.hypot(ax - bx, az - bz);
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const leapsAfter = (line: Line, index: number): boolean => line[index]!.level - (line[index + 1]?.level ?? line[index]!.level) > LEAP;

export function jointsOf(lines: readonly Line[], within = ON_THE_LINE): readonly (Joint | undefined)[] {
  return lines.map((line, river) => {
    const end = line.at(-1)!.at;
    let nearest: (Joint & { readonly metres: number }) | undefined;
    lines.slice(0, river).forEach((other, into) => other.forEach(({ at }, index) => {
      const metres = apart(at, end);
      if (metres <= (nearest?.metres ?? within)) nearest = { into, index, metres };
    }));
    return nearest;
  });
}

export function coveredBy(other: readonly OtherWater[], at: Vec3): number {
  return other.reduce((most, { at: from, half }, index) => {
    const next = other[index + 1];
    if (!next) return most;
    const long = Math.max(distanceBetween(from, next.at), 1e-6);
    const share = Math.max(0, Math.min(1, from.reduce((sum, value, axis) => sum + (at[axis]! - value) * (next.at[axis]! - value), 0) / long ** 2));
    const wide = mixed(half, next.half, share);
    const middle: Vec3 = [mixed(from[0], next.at[0], share), mixed(from[1], next.at[1], share), mixed(from[2], next.at[2], share)];
    return Math.max(most, Math.min(1, (wide - distanceBetween(middle, at)) / (wide * COVERED.over)));
  }, 0);
}

interface Taking extends Pick<RiverPoint, 'level' | 'half' | 'deep' | 'speed' | 'white'> {
  readonly inside: number;
}

function takenInBy(line: Line, [x, z]: Flat): Taking {
  return line.reduce<Taking | undefined>((best, from, index) => {
    const to = line[index + 1];
    if (!to || leapsAfter(line, index)) return best;
    const [dx, dz] = [to.at[0] - from.at[0], to.at[1] - from.at[1]];
    const share = Math.max(0, Math.min(1, ((x - from.at[0]) * dx + (z - from.at[1]) * dz) / Math.max(dx * dx + dz * dz, 1e-9)));
    const half = mixed(from.half, to.half, share);
    const inside = half - apart([x, z], [from.at[0] + dx * share, from.at[1] + dz * share]);
    if (best && inside <= best.inside) return best;
    return { inside, half, level: mixed(from.level, to.level, share), deep: mixed(from.deep, to.deep, share), speed: mixed(from.speed, to.speed, share), white: mixed(from.white, to.white, share) };
  }, undefined)!;
}

const metresAlong = (line: Line): readonly number[] => line.reduce<number[]>((sums, { at }, index) => [...sums, index === 0 ? 0 : sums[index - 1]! + apart(line[index - 1]!.at, at)], []);

const headingAt = (line: Line, index: number): Flat => {
  const [from, to] = [line[Math.max(0, index - 1)]!.at, line[Math.min(line.length - 1, index + 1)]!.at];
  const long = Math.max(apart(from, to), 1e-6);
  return [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
};

function meetsAt(other: Line, index: number, metres: number): number {
  let [place, gone] = [index, 0];
  while (gone < metres && place < other.length - 2 && !leapsAfter(other, place) && !leapsAfter(other, place + 1)) gone += apart(other[place]!.at, other[++place]!.at);
  return place;
}

function widened(other: Line, meeting: number, side: number, { widens, before, after }: RiverManner['joints']): Line {
  const gone = metresAlong(other);
  return other.map((point, index) => {
    const metres = gone[index]! - gone[meeting]!;
    const share = metres < 0 ? smoothstep(-before * side, 0, metres) : 1 - smoothstep(0, after, metres);
    return share === 0 ? point : { ...point, half: mixed(point.half, Math.hypot(point.half, widens * side), share) };
  });
}

function bentInto(line: Line, lastLip: number, other: Line, meeting: number, { bendsOver, enters }: RiverManner['joints']): Line {
  const gone = metresAlong(line);
  const whole = gone.at(-1)!;
  const start = Math.min(line.length - 2, Math.max(lastLip + 1, gone.findIndex((metres) => whole - metres <= bendsOver)));
  const [from, to] = [line[start]!.at, other[meeting]!.at];
  const [ahead, along] = [headingAt(line, start), headingAt(other, meeting)];
  const side = Math.sign(along[0] * (from[1] - to[1]) - along[1] * (from[0] - to[0])) || 1;
  const arrives: Flat = [along[0] * enters[0] + along[1] * side * enters[1], along[1] * enters[0] - along[0] * side * enters[1]];
  const long = apart(from, to);
  return line.map((point, index) => {
    if (index <= start) return point;
    const share = (gone[index]! - gone[start]!) / (whole - gone[start]!);
    const curved = (axis: 0 | 1): number => {
      const [square, cube] = [share ** 2, share ** 3];
      return (2 * cube - 3 * square + 1) * from[axis] + (cube - 2 * square + share) * long * ahead[axis] + (3 * square - 2 * cube) * to[axis] + (cube - square) * long * arrives[axis];
    };
    return { ...point, at: share === 1 ? to : [curved(0), curved(1)] };
  });
}

function levelled(line: Line, lastLip: number, other: Line, { joints: { slopes, steepens, widens, narrows, bendsOver }, falls: { rapidFrom, rapidFull } }: RiverManner): Line {
  const gone = metresAlong(line);
  const takes = line.map(({ at }, index) => (gone.at(-1)! - gone[index]! > bendsOver * 2 ? undefined : takenInBy(other, at)));
  const enters = Math.min(line.length - 1, takes.findLastIndex((take) => take === undefined || take.inside < 0) + 1);
  const bank = takes[enters]!;
  const slopedTo = (metres: number): number => bank.level + slopes * metres + metres ** 2 * steepens;
  const surface = line.map(({ level }, index) => {
    if (index >= enters) return takes[index]!.level;
    return index <= lastLip ? level : Math.max(bank.level, Math.min(level, slopedTo(gone[enters]! - gone[index]!)));
  });
  for (let index = surface.length - 2; index >= 0; index--) surface[index] = Math.max(surface[index]!, surface[index + 1]!);
  const rapidAt = (index: number): number => {
    const [level, on] = [surface[index]!, surface[index + 1] ?? surface[index]!];
    const isLowered = index > lastLip && level < line[index]!.level;
    return isLowered ? smoothstep(rapidFrom, rapidFull, (level - on) / Math.max((gone[index + 1] ?? Infinity) - gone[index]!, 1e-6)) : 0;
  };
  return line.map((point, index) => {
    const take = takes[index];
    const white = Math.max(point.white, rapidAt(index));
    const near = 1 - smoothstep(0, point.half * 4, gone[enters]! - gone[index]!);
    if (!take || near === 0) return { ...point, white, level: surface[index]! };
    const within = smoothstep(-0.5, 0.6, take.inside / take.half);
    const wide = point.half * (1 + widens * 0.5 * near);
    const half = mixed(wide, Math.min(wide, take.half * narrows), within);
    const trough = take.deep * (1 - (1 - Math.min(1, half / take.half)) ** 2);
    return { ...point, half, level: surface[index]!, deep: mixed(point.deep, trough, within), speed: mixed(point.speed, take.speed, within), white: mixed(white, take.white, within), leaves: Math.max(0, Math.min(1, take.inside / (take.half * COVERED.over))) };
  });
}

export function joinedIn({ lines, falls }: RiverNet, manner: RiverManner): RiverNet {
  const { joints, pointMetres } = manner;
  const met: Line[] = [...lines];
  jointsOf(lines, pointMetres * 1.5).forEach((joint, river) => {
    if (!joint) return;
    const { half } = met[river]!.at(-1)!;
    const taking = met[joint.into]!;
    const meeting = meetsAt(taking, joint.index, joints.slants * (half + taking[joint.index]!.half));
    met[joint.into] = widened(taking, meeting, half, joints);
    const lastLip = Math.max(-1, ...falls.flatMap(({ river: falling, lip }) => (falling === river ? [lip] : [])));
    met[river] = levelled(bentInto(met[river]!, lastLip, met[joint.into]!, meeting, joints), lastLip, met[joint.into]!, manner);
  });
  return { lines: met, falls: falls.map((fall) => ({ ...fall, drop: met[fall.river]![fall.lip]!.level - met[fall.river]![fall.lip + 1]!.level })) };
}
