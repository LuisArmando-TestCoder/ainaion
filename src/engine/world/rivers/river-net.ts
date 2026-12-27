/** @central The rivers of a country. Each one springs from the highest ground that is still free, and ants look for its way to the sea or into a river that is already there. The way is found once and then kept. On level ground it swings from side to side as real rivers do, a tight swing about twelve widths long (Leopold and Wolman 1960) upon a slow and wide one, and it runs straight where it is steep. Width and depth grow with the water a river carries and vary along it, and the current follows from both: where the same water has less room it runs faster (Leopold and Maddock 1953). For long stretches it has carved a `channel` into the land, up to `deep` metres down between steep walls. The surface never rises downstream. Where the ground drops more than `falls.from` metres within `falls.within`, the drop is taken in one leap, and on a high flank in several of many heights, one pool above the other: that is a waterfall, and a small pool is dug under it, which lies level to its end before the river may fall again. The higher it is, the farther out its water lands, so the rock behind it is a slope that the grid of the ground can still draw. `leaves` rises to 1 where a river runs out into the sea or into another. */
import { mappedPatiently, type Patient } from '../../math/patience.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import type { Flat } from '../woodland/stream.ts';
import { type AntGround, antsFindPatiently } from './ants.ts';
import { type Country, netOver } from './country.ts';

export const RIVERS = {
  most: 4,
  springsApart: 520,
  springsOver: 14,
  closed: 1e3,
  climbs: 90,
  steepest: 0.35,
  joinsCloser: 60,
  pointMetres: 5,
  leastFall: 10,
  smooths: 30,
  swings: { waves: [{ metres: 400, by: 78 }, { metres: 128, by: 34 }], calmOver: 0.2, startsAfter: 120, climbs: 1.2, halvings: 5 },
  spring: { half: 1.6, deep: 0.35 },
  grows: { half: 3.6, deep: 0.75, over: 1500, joined: 0.35 },
  varies: { half: 0.28, deep: 0.35, metres: 70 },
  flow: { gentle: 0.75, steep: 4.2, least: 0.35, most: 3.6 },
  cuts: 0.55,
  channel: { deep: 8, metres: 330, opens: [-0.3, 0.05], startsAfter: [60, 220], endsBefore: [60, 260] },
  mouth: { over: 60, widens: 1.8, deep: 0.12, leavesOver: 48, joinsOver: 8 },
  falls: { from: 3, tallest: [8, 26], within: 15, goesOn: 0.18, leaps: { least: 1.5, perMetre: 0.4, most: 7.5 }, rapidFrom: 0.05, rapidFull: 0.2 },
  pool: { metres: 17, clearOfFoot: 2.5, widens: 0.9, deepens: 1.5 },
  salt: 530,
  stride: 64,
} as const;

export interface RiverPoint {
  readonly at: Flat;
  readonly level: number;
  readonly half: number;
  readonly deep: number;
  readonly speed: number;
  readonly white: number;
  readonly leaves: number;
  readonly carved: number;
}

export interface RiverFall {
  readonly river: number;
  readonly lip: number;
  readonly drop: number;
}

export interface RiverNet {
  readonly lines: readonly (readonly RiverPoint[])[];
  readonly falls: readonly RiverFall[];
}

export interface RiverGround {
  readonly country: Country;
  readonly heightAt: (at: Flat) => number;
  readonly isOpen: (at: Flat) => boolean;
  readonly seaLevel: number;
  readonly seed: number;
}

const apart = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.hypot(ax - bx, az - bz);

export function evenly(line: readonly Flat[], metres: number): readonly Flat[] {
  const even: Flat[] = [line[0]!];
  let left = metres;
  for (let index = 1; index < line.length; index++) {
    const [from, to] = [line[index - 1]!, line[index]!];
    const long = apart(from, to);
    let along = left;
    for (; along <= long; along += metres) even.push([from[0] + ((to[0] - from[0]) * along) / long, from[1] + ((to[1] - from[1]) * along) / long]);
    left = along - long;
  }
  return even;
}

export function rounded(line: readonly Flat[], passes: number): readonly Flat[] {
  return Array.from({ length: passes }).reduce<readonly Flat[]>((before) => before.map((at, index) => {
    const [back, on] = [before[index - 1], before[index + 1]];
    return back && on ? [(back[0] + 2 * at[0] + on[0]) / 4, (back[1] + 2 * at[1] + on[1]) / 4] : at;
  }), line);
}

export const alongAt = (line: readonly Flat[], index: number): Flat => {
  const [from, to] = [line[Math.max(0, index - 1)]!, line[Math.min(line.length - 1, index + 1)]!];
  const long = Math.max(apart(from, to), 1e-6);
  return [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
};

function* swung(line: readonly Flat[], { heightAt, seed }: RiverGround): Patient<readonly Flat[]> {
  const { calmOver, startsAfter, waves, climbs, halvings } = RIVERS.swings;
  const reach = Math.round(24 / RIVERS.pointMetres);
  const shares = yield* mappedPatiently(line, (_, index) => {
    const [before, after] = [line[Math.max(0, index - reach)]!, line[Math.min(line.length - 1, index + reach)]!];
    const grade = Math.abs(heightAt(before) - heightAt(after)) / Math.max(apart(before, after), 1);
    const ends = Math.min(index, line.length - 1 - index) * RIVERS.pointMetres;
    return smoothstep(0, startsAfter, ends) * (1 - smoothstep(0, calmOver, grade));
  }, RIVERS.stride);
  const asideAt = (index: number): number => waves.reduce((sum, { metres, by }, turn) => sum + by * Math.sin((index * RIVERS.pointMetres * 2 * Math.PI) / metres + 2.6 * Math.PI * gradientNoise3((index * RIVERS.pointMetres) / (metres * 1.7), turn + 0.5, line.length, seed + RIVERS.salt)), 0);
  const eased = yield* mappedPatiently(shares, (share, index) => {
    const [ax, az] = alongAt(line, index);
    const [x, z] = line[index]!;
    let kept = share * asideAt(index);
    for (let halving = 0; halving < halvings && heightAt([x - az * kept, z + ax * kept]) > heightAt([x, z]) + climbs; halving++) kept /= 2;
    return kept;
  }, RIVERS.stride);
  const swings = eased.map((_, index) => {
    const near = eased.slice(Math.max(0, index - 4), index + 5);
    return near.reduce((sum, aside) => sum + aside, 0) / near.length;
  });
  return evenly(rounded(line.map(([x, z], index): Flat => {
    const [ax, az] = alongAt(line, index);
    return [x - az * swings[index]!, z + ax * swings[index]!];
  }), 4), RIVERS.pointMetres);
}

export function* growRiversPatiently(ground: RiverGround): Patient<RiverNet> {
  const { country, heightAt, isOpen, seaLevel, seed } = ground;
  const net = netOver(country);
  const heights = yield* mappedPatiently(Array.from({ length: net.places }, (_, place) => net.flatOf(place)), (at) => (isOpen(at) ? heightAt(at) : RIVERS.closed), RIVERS.stride);
  const sea = heights.flatMap((height, place) => (height <= seaLevel ? [place] : []));
  const lines: (readonly RiverPoint[])[] = [];
  const falls: RiverFall[] = [];
  const springs: Flat[] = [];
  if (sea.length === 0) return { lines, falls };

  const antGround = (): AntGround => ({
    places: net.places,
    beside: net.beside,
    goals: [...new Set([...sea, ...lines.flat().map(({ at }) => net.placeAt(at))])],
    cost: (from, to) => {
      const [here, there] = [heights[from]!, heights[to]!];
      if (there === RIVERS.closed) return Infinity;
      const metres = apart(net.flatOf(from), net.flatOf(to));
      const rises = Math.max(0, there - here);
      return metres * (1 - 0.6 * Math.min(1, Math.max(0, here - there) / metres / RIVERS.steepest)) + RIVERS.climbs * rises;
    },
  });

  const nextSpring = (tried: ReadonlySet<number>): number | undefined => {
    const drawn = [...springs, ...lines.flat().map(({ at }) => at)];
    return heights.reduce<number | undefined>((highest, height, place) => {
      if (height === RIVERS.closed || height < RIVERS.springsOver || tried.has(place) || height <= (highest === undefined ? 0 : heights[highest]!)) return highest;
      return drawn.every((other) => apart(other, net.flatOf(place)) > RIVERS.springsApart) ? place : highest;
    }, undefined);
  };

  function* flowing(path: readonly Flat[]): Patient<{ readonly points: readonly RiverPoint[]; readonly falls: readonly RiverFall[] }> {
    const river = lines.length;
    const joined = lines.flatMap((line) => line).reduce<RiverPoint | undefined>((nearest, point) => (apart(point.at, path.at(-1)!) < Math.min(RIVERS.joinsCloser, nearest ? apart(nearest.at, path.at(-1)!) : Infinity) ? point : nearest), undefined);
    const course = joined ? [...path, joined.at] : path;
    const line = yield* swung(evenly(rounded(evenly(course, RIVERS.pointMetres), RIVERS.smooths), RIVERS.pointMetres), ground);
    const lowest = joined?.level ?? seaLevel;
    const { from, tallest, within, goesOn, leaps, rapidFrom, rapidFull } = RIVERS.falls;
    const window = Math.round(within / RIVERS.pointMetres);
    const whole = line.length * RIVERS.pointMetres;
    const { deep: channelDeep, metres: channelMetres, opens, startsAfter, endsBefore } = RIVERS.channel;
    const channels = line.map((_, index) => {
      const metres = index * RIVERS.pointMetres;
      return smoothstep(...opens, gradientNoise3(metres / channelMetres, river + 0.5, 0.5, seed + RIVERS.salt + 3)) * smoothstep(...startsAfter, metres) * smoothstep(...endsBefore, whole - metres);
    });
    const lands = yield* mappedPatiently(line, heightAt, RIVERS.stride);
    const surface = lands.reduce<number[]>((levels, land, index) => [...levels, Math.max(lowest, Math.min(levels.at(-1) ?? Infinity, land - RIVERS.cuts - channelDeep * channels[index]!))], []);
    const calm = Math.round(RIVERS.pool.metres / RIVERS.pointMetres);
    const lips: number[] = [];
    const end = surface.length - 1;
    const pooledAt = (foot: number): number => surface[Math.min(end, foot + calm)]!;
    for (let index = 0; index < end; index++) {
      let last = Math.min(end, index + window);
      if (surface[index]! - surface[last]! < from) continue;
      const taken = tallest[0] + (tallest[1] - tallest[0]) * smoothstep(-0.4, 0.4, gradientNoise3(index * 0.31, river + 0.5, 0.5, seed + RIVERS.salt + 2));
      while (last < end && surface[index]! - pooledAt(last + 1) < taken && surface[last]! - surface[last + 1]! > goesOn * RIVERS.pointMetres) last++;
      const steepest = Array.from({ length: last - index }, (_, step) => index + step).reduce((most, step) => (surface[step]! - surface[step + 1]! > surface[most]! - surface[most + 1]! ? step : most), index);
      const [top, foot] = [surface[index]!, pooledAt(last)];
      for (let step = index; step <= steepest; step++) surface[step] = top;
      for (let step = steepest + 1; step <= Math.min(end, last + calm); step++) surface[step] = foot;
      lips.push(steepest);
      index = last + calm - 1;
    }
    const isLip = new Set(lips);
    const leapOf = (lip: number): number => Math.min(leaps.most, leaps.least + leaps.perMetre * (surface[lip]! - surface[lip + 1]!));
    const points = line.flatMap((at, index): readonly RiverPoint[] => {
      const metres = index * RIVERS.pointMetres;
      const grown = smoothstep(0, RIVERS.grows.over, metres);
      const vary = (turn: number): number => gradientNoise3(metres / RIVERS.varies.metres, river + 0.5, turn + 0.5, seed + RIVERS.salt + 1);
      const toMouth = joined ? 0 : 1 - smoothstep(0, RIVERS.mouth.over, whole - metres);
      const lip = lips.filter((place) => place < index).at(-1);
      const past = lip === undefined ? Infinity : (index - lip) * RIVERS.pointMetres - leapOf(lip);
      const pooled = past < RIVERS.pool.metres ? Math.sin((Math.PI * Math.max(0, past)) / RIVERS.pool.metres) ** 2 * (1 - toMouth) : 0;
      const half = (RIVERS.spring.half + (RIVERS.grows.half - RIVERS.spring.half) * grown) * (1 + RIVERS.varies.half * vary(0)) * (1 + RIVERS.mouth.widens * toMouth) * (1 + RIVERS.pool.widens * pooled);
      const plain = (RIVERS.spring.deep + (RIVERS.grows.deep - RIVERS.spring.deep) * grown) * (1 + RIVERS.varies.deep * vary(1));
      const deep = plain + (RIVERS.mouth.deep - plain) * toMouth + RIVERS.pool.deepens * pooled;
      const [before, after] = [surface[Math.max(0, index - 2)]!, surface[Math.min(surface.length - 1, index + 2)]!];
      const grade = isLip.has(index) || past < 11 ? 0 : (before - after) / (4 * RIVERS.pointMetres);
      const room = (RIVERS.spring.half + (RIVERS.grows.half - RIVERS.spring.half) * grown) * (RIVERS.spring.deep + (RIVERS.grows.deep - RIVERS.spring.deep) * grown);
      const speed = Math.max(RIVERS.flow.least, Math.min(RIVERS.flow.most, ((RIVERS.flow.gentle + RIVERS.flow.steep * Math.sqrt(Math.max(0, grade))) * room) / Math.max(half * deep, 0.2)));
      const white = Math.max(smoothstep(rapidFrom, rapidFull, grade), past < RIVERS.pool.metres ? 1 - smoothstep(0, RIVERS.pool.metres * 0.8, past) : 0);
      const leaves = 1 - Math.min(1, (line.length - 1 - index) * RIVERS.pointMetres / (joined ? RIVERS.mouth.joinsOver : RIVERS.mouth.leavesOver));
      const point: RiverPoint = { at, level: surface[index]!, half, deep, speed, white, leaves, carved: channels[index]! };
      if (past < RIVERS.pool.clearOfFoot) return [];
      if (!isLip.has(index)) return [point];
      const [ax, az] = alongAt(line, index);
      return [point, { ...point, at: [at[0] + ax * leapOf(index), at[1] + az * leapOf(index)], level: surface[index + 1]!, white: 1 }];
    });
    const leapt = points.flatMap(({ level }, lip): readonly RiverFall[] => {
      const drop = level - (points[lip + 1]?.level ?? level);
      return drop >= from ? [{ river, lip, drop }] : [];
    });
    return { points, falls: leapt };
  }

  const tried = new Set<number>();
  while (lines.length < RIVERS.most) {
    const spring = nextSpring(tried);
    if (spring === undefined) break;
    tried.add(spring);
    springs.push(net.flatOf(spring));
    const way = yield* antsFindPatiently(antGround(), spring, seed + RIVERS.salt + lines.length);
    if (!way) continue;
    const found = yield* flowing(way.places.map(net.flatOf));
    if (found.points[0]!.level - found.points.at(-1)!.level < RIVERS.leastFall) continue;
    lines.push(found.points);
    falls.push(...found.falls);
    yield;
  }
  return { lines, falls };
}
