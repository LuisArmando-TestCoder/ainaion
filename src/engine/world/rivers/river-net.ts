/** @central The rivers of a country. Each one springs from the highest ground that is still free, and ants look for its way to the sea or into a river that is already there. The way is found once and then kept. On level ground it swings from side to side as real rivers do, a tight swing about twelve widths long (Leopold and Wolman 1960) upon a slow and wide one, and it runs straight where it is steep. A swing may carry it up a ridge, so it then `settles`: wherever the land stands more than `rises` metres over the lowest it has passed, it slides aside downhill, step by step, as water does, and only cuts through what has no lower way round. A hollow with a shore all round `fills` instead: the river stands in it as a level pond from shore to shore, up to its brim, and spills over on the far side. Width and depth grow with the water a river carries and vary along it, and the current follows from both: where the same water has less room it runs faster (Leopold and Maddock 1953). For long stretches it has carved a `channel` into the land, up to `deep` metres down between steep walls. The surface never rises downstream. Where the ground drops more than `falls.from` metres within `falls.within`, the drop is taken in one leap, and on a high flank in several of many heights, one pool above the other: that is a waterfall, and a small pool is dug under it, which lies level to its end before the river may fall again. The higher it is, the farther out its water lands, so the rock behind it is a slope that the grid of the ground can still draw. `leaves` rises to 1 where a river runs out into the sea or into another. Last of all `river-joins.ts` makes one water of every two rivers that meet, as `joints` directs.

This is the one simulator of running water, above ground and below it. `gatheredIn` then adds up the water: a river carries what its own spring gives, what seeps in along the way and all of every river that has joined it, and it is as wide and as deep as that takes. A river does not start as a river: it wells up as a rill that one can step over and gathers over `wells.over` metres. Its caller directs it and never places a river: a `manner` says how such rivers behave, `springs` where water comes out when it is not the highest ground, `restsAt` which water lies still and takes the river in, and `harder` where the water would rather not go. */
import type { Loosened } from '../../math/loosened.ts';
import { mappedPatiently, type Patient } from '../../math/patience.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import type { Flat } from '../woodland/stream.ts';
import { type AntGround, ANTS, antsFindPatiently, type Troop } from './ants.ts';
import { netOver, type NetPlan } from './country.ts';
import { joinedIn, jointsOf } from './river-joins.ts';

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
  swings: { waves: [{ metres: 400, by: 78 }, { metres: 128, by: 34 }], calmOver: 0.2, steepKeeps: 0, startsAfter: 120, climbs: 1.2, halvings: 5 },
  settles: { passes: 180, step: 3, metres: 2.4, rises: [1.5, 3], keepsEnds: 40, eases: 20 },
  fills: { looks: 300, most: 6, from: 1.5, widest: 64, step: 2, tries: 4, smooths: 2, opens: 0.8, offLip: 2, sameLevel: 0.2 },
  spring: { half: 1.6, deep: 0.55 },
  wells: { half: 0.55, deep: 0.8, over: 40 },
  grows: { half: 3.6, deep: 1.1, over: 1500, joined: 0.35 },
  varies: { half: 0.28, deep: 0.35, metres: 70 },
  flow: { gentle: 0.75, steep: 4.2, least: 0.35, most: 3.6 },
  cuts: 0.55,
  channel: { deep: 8, metres: 330, opens: [-0.3, 0.05], startsAfter: [60, 220], endsBefore: [60, 260] },
  meets: { still: 0.02, river: 0.35, over: 0, beyond: 1e3 },
  joints: { slants: 1, bendsOver: 32, enters: [0.8, 0.6], slopes: 0.05, steepens: 0.0025, narrows: 0.75, widens: 0.8, before: 2.5, after: 70 },
  gathers: { joins: 0, perMetre: 0, widens: 0.5, deepens: 0.36, over: 3 },
  mouth: { over: 60, widens: 1.8, deep: 0.12, leavesOver: 48, joinsOver: 8, calms: 0, speed: 0.35 },
  falls: { from: 3, tallest: [8, 26], rarer: 1, spreads: 0.4, within: 15, goesOn: 0.18, leaps: { least: 1.5, perMetre: 0.4, most: 7.5 }, hops: 0, rapidFrom: 0.05, rapidFull: 0.2 },
  pool: { metres: 17, varies: [1, 1], digs: Infinity, clearOfFoot: 2.5, widens: 0.9, deepens: 1.5 },
  salt: 530,
  stride: 64,
} as const;

export type RiverManner = Loosened<typeof RIVERS> & { readonly troop?: Troop };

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
  readonly country: NetPlan;
  readonly heightAt: (at: Flat) => number;
  readonly isOpen: (at: Flat) => boolean;
  readonly restsAt: (at: Flat, height: number) => number | undefined;
  readonly stillAt?: (at: Flat) => number | undefined;
  readonly seed: number;
  readonly manner?: RiverManner;
  readonly springs?: readonly Flat[];
  readonly harder?: (at: Flat) => number;
  readonly startsUnder?: number;
  readonly carries?: (spring: Flat) => number;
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

function reaching(line: readonly Flat[], end: Flat, metres: number): readonly Flat[] {
  const last = line.at(-1)!;
  return apart(last, end) < metres / 2 ? line : [...line, ...evenly([last, end], metres).slice(1)];
}

export function rounded(line: readonly Flat[], passes: number): readonly Flat[] {
  return Array.from({ length: passes }).reduce<readonly Flat[]>((before) => before.map((at, index) => {
    const [back, on] = [before[index - 1], before[index + 1]];
    return back && on ? [(back[0] + 2 * at[0] + on[0]) / 4, (back[1] + 2 * at[1] + on[1]) / 4] : at;
  }), line);
}

const footOf = (line: readonly Flat[], lip: number, points: number): Flat => {
  const whole = Math.min(line.length - 2, lip + Math.floor(points));
  const [from, to] = [line[whole]!, line[whole + 1]!];
  const share = Math.min(1, lip + points - whole);
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
};

export const alongAt = (line: readonly Flat[], index: number): Flat => {
  const [from, to] = [line[Math.max(0, index - 1)]!, line[Math.min(line.length - 1, index + 1)]!];
  const long = Math.max(apart(from, to), 1e-6);
  return [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
};

function* swung(line: readonly Flat[], { heightAt, seed, manner = RIVERS }: RiverGround): Patient<readonly Flat[]> {
  const R: RiverManner = manner;
  const { calmOver, steepKeeps, startsAfter, waves, climbs, halvings } = R.swings;
  const reach = Math.round(24 / R.pointMetres);
  const shares = yield* mappedPatiently(line, (_, index) => {
    const [before, after] = [line[Math.max(0, index - reach)]!, line[Math.min(line.length - 1, index + reach)]!];
    const grade = Math.abs(heightAt(before) - heightAt(after)) / Math.max(apart(before, after), 1);
    const ends = Math.min(index, line.length - 1 - index) * R.pointMetres;
    return smoothstep(0, startsAfter, ends) * (1 - (1 - steepKeeps) * smoothstep(0, calmOver, grade));
  }, R.stride);
  const asideAt = (index: number): number => waves.reduce((sum, { metres, by }, turn) => sum + by * Math.sin((index * R.pointMetres * 2 * Math.PI) / metres + 2.6 * Math.PI * gradientNoise3((index * R.pointMetres) / (metres * 1.7), turn + 0.5, line.length, seed + R.salt)), 0);
  const eased = yield* mappedPatiently(shares, (share, index) => {
    const [ax, az] = alongAt(line, index);
    const [x, z] = line[index]!;
    let kept = share * asideAt(index);
    for (let halving = 0; halving < halvings && heightAt([x - az * kept, z + ax * kept]) > heightAt([x, z]) + climbs; halving++) kept /= 2;
    return kept;
  }, R.stride);
  const swings = eased.map((_, index) => {
    const near = eased.slice(Math.max(0, index - 4), index + 5);
    return near.reduce((sum, aside) => sum + aside, 0) / near.length;
  });
  return evenly(rounded(line.map(([x, z], index): Flat => {
    const [ax, az] = alongAt(line, index);
    return [x - az * swings[index]!, z + ax * swings[index]!];
  }), 4), R.pointMetres);
}

export const asideOf = ([x, z]: Flat, [ax, az]: Flat, metres: number): Flat => [x - az * metres, z + ax * metres];

function respaced(line: readonly Flat[], isMoved: (index: number) => boolean): readonly Flat[] {
  const spaced: Flat[] = [line[0]!];
  for (let first = 1; first < line.length; ) {
    let past = first;
    while (past < line.length - 1 && isMoved(past)) past++;
    const stretch = rounded(line.slice(first - 1, past + 1), 2);
    const long = stretch.slice(1).reduce((sum, at, index) => sum + apart(at, stretch[index]!), 0);
    spaced.push(...evenly(stretch, long / (stretch.length - 1)).slice(1, stretch.length - 1), line[past]!);
    first = past + 1;
  }
  return spaced;
}

function* settledPatiently(line: readonly Flat[], { heightAt, isOpen, manner = RIVERS }: RiverGround): Patient<readonly Flat[]> {
  const R: RiverManner = manner;
  const { passes, step, metres, rises, keepsEnds, eases } = R.settles;
  const reach = Math.round(eases / R.pointMetres);
  let settled = line;
  for (let pass = 0; pass < passes; pass++) {
    let lowest = Infinity;
    const climbs = (yield* mappedPatiently(settled, heightAt, R.stride)).map((height) => {
      lowest = Math.min(lowest, height);
      return smoothstep(...rises, height - lowest);
    });
    if (climbs.every((share) => share === 0)) break;
    const whole = settled.length - 1;
    const moved = yield* mappedPatiently(settled, (at, index): Flat => {
      const share = climbs[index]! * smoothstep(0, keepsEnds, Math.min(index, whole - index) * R.pointMetres);
      if (share === 0) return at;
      const along = alongAt(settled, index);
      const [one, other] = [asideOf(at, along, step), asideOf(at, along, -step)];
      const lower = Math.sign(heightAt(other) - heightAt(one));
      const next = asideOf(at, along, lower * share * metres);
      return isOpen(next) ? next : at;
    }, R.stride);
    settled = respaced(moved, (index) => climbs.slice(Math.max(0, index - reach), index + reach + 1).some((share) => share > 0));
  }
  return settled;
}

interface Basin {
  readonly aside: number;
  readonly half: number;
  readonly deep: number;
}

interface Pond extends Basin {
  readonly level: number;
}

type Filling = RiverManner['fills'];

function shoreToShore(at: Flat, along: Flat, level: number, { widest, step }: Filling, heightAt: RiverGround['heightAt']): Pond | undefined {
  let lowest = heightAt(at);
  const shoreOn = (side: -1 | 1): number | undefined => {
    for (let metres = step; metres <= widest; metres += step) {
      const height = heightAt(asideOf(at, along, side * metres));
      if (height > level) return metres - step / 2;
      lowest = Math.min(lowest, height);
    }
    return undefined;
  };
  const [one, other] = [shoreOn(1), shoreOn(-1)];
  return one === undefined || other === undefined ? undefined : { level, aside: (one - other) / 2, half: (one + other) / 2, deep: level - lowest };
}

export function pondsAlong(line: readonly Flat[], lands: readonly number[], { heightAt, manner = RIVERS }: Pick<RiverGround, 'heightAt' | 'manner'>): readonly (Pond | undefined)[] {
  const { pointMetres, cuts, fills } = manner;
  const looks = Math.round(fills.looks / pointMetres);
  const ponds: (Pond | undefined)[] = lands.map(() => undefined);
  let runs = Infinity;
  for (let first = 0; first < lands.length; first++) {
    const brim = Math.min(runs, Math.max(...lands.slice(first, first + looks)) - cuts);
    const end = lands.findIndex((land, index) => index >= first && land - cuts >= brim);
    const past = end < 0 ? first : end;
    const bottom = Math.min(...lands.slice(first, past + 1)) - cuts;
    if (brim - bottom >= fills.from && past > first) {
      for (let tried = 0; tried < fills.tries; tried++) {
        const level = Math.min(brim, bottom + fills.most) - ((brim - bottom) * tried) / fills.tries;
        const drowned = lands.flatMap((land, index) => (index >= first && index < past && land < level ? [index] : []));
        const shaped = drowned.map((index) => shoreToShore(line[index]!, alongAt(line, index), level, fills, heightAt));
        if (shaped.length === 0 || shaped.includes(undefined)) continue;
        drowned.forEach((index, each) => (ponds[index] = shaped[each]));
        break;
      }
      first = past - 1;
    }
    runs = Math.min(runs, lands[first]! - cuts);
  }
  return ponds;
}

const NO_BASIN: Basin = { aside: 0, half: 0, deep: 0 };

function basinsOf(ponds: readonly (Pond | undefined)[], surface: readonly number[], { manner = RIVERS }: Pick<RiverGround, 'manner'>): readonly Basin[] {
  const { pointMetres, fills: { opens, offLip, sameLevel, smooths } } = manner;
  const isFilled = (index: number): boolean => ponds[index] !== undefined && Math.abs(ponds[index].level - surface[index]!) < sameLevel && Math.abs(surface[Math.min(index + offLip, surface.length - 1)]! - surface[index]!) < sameLevel;
  const halves = ponds.map((pond, index) => (pond && isFilled(index) ? pond.half : 0));
  const order = ponds.map((_, index) => index);
  for (const way of [order, order.toReversed()]) {
    let widest = 0;
    for (const index of way) {
      halves[index] = Math.min(halves[index]!, widest + opens * pointMetres);
      widest = halves[index];
    }
  }
  const shaped = ponds.map((pond, index): Basin => {
    const share = pond ? halves[index]! / pond.half : 0;
    return pond && share > 0 ? { aside: pond.aside * share, half: halves[index]!, deep: pond.deep * share } : NO_BASIN;
  });
  const meanAt = (index: number, of: keyof Basin): number => Array.from({ length: 2 * smooths + 1 }, (_, step) => shaped[index + step - smooths]?.[of] ?? 0).reduce((sum, value) => sum + value, 0) / (2 * smooths + 1);
  return shaped.map((_, index) => ({ aside: meanAt(index, 'aside'), half: meanAt(index, 'half'), deep: meanAt(index, 'deep') }));
}

export function* growRiversPatiently(ground: RiverGround): Patient<RiverNet> {
  const { country, heightAt, isOpen, restsAt, stillAt = () => undefined, seed, manner = RIVERS, harder = () => 1, startsUnder = Infinity, carries = () => 1 } = ground;
  const R: RiverManner = manner;
  const net = netOver(country);
  const heights = yield* mappedPatiently(Array.from({ length: net.places }, (_, place) => net.flatOf(place)), (at) => (isOpen(at) ? heightAt(at) : R.closed), R.stride);
  const rests = heights.map((height, place) => (height === R.closed ? undefined : restsAt(net.flatOf(place), height)));
  const sea = rests.flatMap((level, place) => (level === undefined ? [] : [place]));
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
      if (there === R.closed || here === R.closed) return Infinity;
      const metres = apart(net.flatOf(from), net.flatOf(to));
      const rises = Math.max(0, there - here);
      return harder(net.flatOf(to)) * metres * (1 - 0.6 * Math.min(1, Math.max(0, here - there) / metres / R.steepest)) + R.climbs * rises;
    },
  });

  const nextSpring = (tried: ReadonlySet<number>): number | undefined => {
    if (ground.springs) return ground.springs.map(net.placeAt).find((place) => !tried.has(place));
    const drawn = [...springs, ...lines.flat().map(({ at }) => at)];
    return heights.reduce<number | undefined>((highest, height, place) => {
      if (height === R.closed || height < R.springsOver || tried.has(place) || height <= (highest === undefined ? 0 : heights[highest]!)) return highest;
      return drawn.every((other) => apart(other, net.flatOf(place)) > R.springsApart) ? place : highest;
    }, undefined);
  };

  function* flowing(path: readonly Flat[]): Patient<{ readonly points: readonly RiverPoint[]; readonly falls: readonly RiverFall[] }> {
    const river = lines.length;
    const joined = lines.flatMap((line) => line).reduce<RiverPoint | undefined>((nearest, point) => (apart(point.at, path.at(-1)!) < Math.min(R.joinsCloser, nearest ? apart(nearest.at, path.at(-1)!) : Infinity) ? point : nearest), undefined);
    const course = joined ? [...path, joined.at] : path;
    const swinging = reaching(yield* swung(evenly(rounded(evenly(course, R.pointMetres), R.smooths), R.pointMetres), ground), course.at(-1)!, R.pointMetres);
    const line = yield* settledPatiently(swinging, ground);
    const stills = line.map(stillAt);
    const enters = stills.findLastIndex((level) => level === undefined) + 1;
    const lowest = stills[enters] ?? joined?.level ?? rests[net.placeAt(path.at(-1)!)]!;
    const meetsAt = Math.min(enters, line.length - 1);
    const { from, tallest, rarer, spreads, within, goesOn, leaps, rapidFrom, rapidFull } = R.falls;
    const window = Math.round(within / R.pointMetres);
    const whole = line.length * R.pointMetres;
    const { deep: channelDeep, metres: channelMetres, opens, startsAfter, endsBefore } = R.channel;
    const channels = line.map((_, index) => {
      const metres = index * R.pointMetres;
      return smoothstep(...opens, gradientNoise3(metres / channelMetres, river + 0.5, 0.5, seed + R.salt + 3)) * smoothstep(...startsAfter, metres) * smoothstep(...endsBefore, whole - metres);
    });
    const lands = yield* mappedPatiently(line, heightAt, R.stride);
    const meetsWithin = (metres: number): number => (joined && stills[enters] === undefined ? R.meets.river : R.meets.still) * Math.min(metres, R.meets.over) + R.meets.beyond * Math.max(0, metres - R.meets.over);
    const ponds = pondsAlong(line, lands, ground);
    const held = ponds.reduceRight<readonly number[]>((levels, pond) => [Math.max(pond?.level ?? -Infinity, levels[0] ?? -Infinity), ...levels], []);
    const surface = lands.reduce<number[]>((levels, land, index) => [...levels, Math.max(lowest, Math.min(levels.at(-1) ?? startsUnder, Math.max(held[index]!, ponds[index]?.level ?? land - R.cuts - channelDeep * channels[index]!), lowest + meetsWithin(Math.max(0, meetsAt - index) * R.pointMetres)))], []);
    const drawnAt = (index: number, turn: number): number => smoothstep(-spreads, spreads, gradientNoise3(index * 0.31, river + 0.5, turn + 0.5, seed + R.salt + 2)) ** rarer;
    const poolAfter = (index: number): number => R.pool.metres * (R.pool.varies[0] + (R.pool.varies[1] - R.pool.varies[0]) * drawnAt(index, 5));
    const lips: number[] = [];
    const pools = new Map<number, number>();
    const end = surface.length - 1;
    for (let index = 0; index < end; index++) {
      let last = Math.min(end, index + window);
      if (surface[index]! - surface[last]! < from) continue;
      const taken = tallest[0] + (tallest[1] - tallest[0]) * drawnAt(index, 0);
      let calm = Math.max(1, Math.round(poolAfter(index) / R.pointMetres));
      const pooledAt = (foot: number): number => surface[Math.min(end, foot + calm)]!;
      const steepestTo = (lowest: number): number => Array.from({ length: lowest - index }, (_, step) => index + step).reduce((most, step) => (surface[step]! - surface[step + 1]! > surface[most]! - surface[most + 1]! ? step : most), index);
      const isTooDeep = (lowest: number): boolean => {
        const foot = pooledAt(lowest);
        const leapt = Math.min(leaps.most, leaps.least + leaps.perMetre * (surface[index]! - foot)) / R.pointMetres;
        return surface[Math.min(end, steepestTo(lowest) + Math.max(1, Math.round(leapt)))]! - foot > R.pool.digs / harder(line[lowest]!);
      };
      while (last < end && !isTooDeep(last + 1) && surface[index]! - pooledAt(last + 1) < taken && surface[last]! - surface[last + 1]! > goesOn * R.pointMetres) last++;
      while (calm > 1 && isTooDeep(last)) calm--;
      const steepest = steepestTo(last);
      const [top, foot] = [surface[index]!, pooledAt(last)];
      for (let step = index; step <= steepest; step++) surface[step] = top;
      for (let step = steepest + 1; step <= Math.min(end, last + calm); step++) surface[step] = foot;
      lips.push(steepest);
      pools.set(steepest, calm * R.pointMetres);
      index = last + calm - 1;
    }
    const isLip = new Set(lips);
    const leapOf = (lip: number): number => {
      const next = lips.find((place) => place > lip) ?? Infinity;
      return Math.min(leaps.most, leaps.least + leaps.perMetre * (surface[lip]! - surface[lip + 1]!), (next - lip) * R.pointMetres - R.pool.clearOfFoot - 0.1);
    };
    const basins = basinsOf(ponds, surface, ground);
    const points = line.flatMap((straight, index): readonly RiverPoint[] => {
      const at = asideOf(straight, alongAt(line, index), basins[index]!.aside);
      const metres = index * R.pointMetres;
      const grown = smoothstep(0, R.grows.over, metres);
      const risen = smoothstep(0, R.wells.over, metres);
      const welled = { half: R.wells.half + (1 - R.wells.half) * risen, deep: R.wells.deep + (1 - R.wells.deep) * risen };
      const vary = (turn: number): number => gradientNoise3(metres / R.varies.metres, river + 0.5, turn + 0.5, seed + R.salt + 1);
      const toMouth = joined ? 0 : 1 - smoothstep(0, R.mouth.over, whole - metres);
      const lip = lips.filter((place) => place < index).at(-1);
      const past = lip === undefined ? Infinity : (index - lip) * R.pointMetres - leapOf(lip);
      const pool = pools.get(lip ?? -1) ?? R.pool.metres;
      const pooled = past < pool ? Math.sin((Math.PI * Math.max(0, past)) / pool) ** 2 * (1 - toMouth) : 0;
      const running = welled.half * (R.spring.half + (R.grows.half - R.spring.half) * grown) * (1 + R.varies.half * vary(0)) * (1 + R.mouth.widens * toMouth) * (1 + R.pool.widens * pooled);
      const half = Math.max(running, basins[index]!.half);
      const plain = welled.deep * (R.spring.deep + (R.grows.deep - R.spring.deep) * grown) * (1 + R.varies.deep * vary(1));
      const deep = plain + (R.mouth.deep - plain) * toMouth + R.pool.deepens * pooled + Math.max(0, basins[index]!.deep - plain);
      const [above, below] = [Math.max(lip === undefined ? 0 : lip + 1, index - 2), Math.min(lips.find((place) => place >= index) ?? end, index + 2)];
      const grade = past < 11 ? 0 : (surface[above]! - surface[below]!) / (Math.max(1, below - above) * R.pointMetres);
      const room = welled.half * welled.deep * (R.spring.half + (R.grows.half - R.spring.half) * grown) * (R.spring.deep + (R.grows.deep - R.spring.deep) * grown);
      const runs = Math.max(R.flow.least, Math.min(R.flow.most, ((R.flow.gentle + R.flow.steep * Math.sqrt(Math.max(0, grade))) * room) / Math.max(half * deep, 0.2)));
      const speed = runs + (R.mouth.speed - runs) * R.mouth.calms * toMouth;
      const white = (1 - R.mouth.calms * toMouth) * Math.max(smoothstep(rapidFrom, rapidFull, grade), past < pool ? 1 - smoothstep(0, pool * 0.8, past) : 0);
      const leaves = 1 - Math.min(1, (line.length - 1 - index) * R.pointMetres / (joined ? R.mouth.joinsOver : R.mouth.leavesOver));
      const point: RiverPoint = { at, level: surface[index]!, half, deep, speed, white, leaves, carved: channels[index]! };
      if (past < R.pool.clearOfFoot) return [];
      if (!isLip.has(index)) return [point];
      return [point, { ...point, at: footOf(line, index, leapOf(index) / R.pointMetres), level: surface[index + 1]!, white: 1 }];
    });
    const leapt = points.flatMap(({ level }, lip): readonly RiverFall[] => {
      const drop = level - (points[lip + 1]?.level ?? level);
      return drop >= from ? [{ river, lip, drop }] : [];
    });
    return { points, falls: leapt };
  }

  const tried = new Set<number>();
  while (lines.length < R.most) {
    const spring = nextSpring(tried);
    if (spring === undefined) break;
    tried.add(spring);
    springs.push(net.flatOf(spring));
    const way = yield* antsFindPatiently(antGround(), spring, seed + R.salt + lines.length, R.troop ?? ANTS);
    if (!way) continue;
    const found = yield* flowing(way.places.map(net.flatOf));
    if (found.points[0]!.level - found.points.at(-1)!.level < R.leastFall) continue;
    lines.push(found.points);
    falls.push(...found.falls);
    yield;
  }
  return joinedIn(gatheredIn({ lines, falls }, R, lines.map(([first]) => carries(first!.at))), R);
}

export function gatheredIn({ lines, falls }: RiverNet, { gathers: { joins, perMetre, widens, deepens, over }, pointMetres }: RiverManner = RIVERS, carries: readonly number[] = []): RiverNet {
  if (joins === 0 && perMetre === 0) return { lines, falls };
  const joinsAt = jointsOf(lines, pointMetres * 1.5);
  const carried: number[][] = lines.map(() => []);
  for (let river = lines.length - 1; river >= 0; river--) {
    let gathered = carries[river] ?? 1;
    carried[river] = lines[river]!.map((_, index) => {
      gathered += perMetre * pointMetres + joinsAt.reduce((sum, joint, other) => sum + (joint?.into === river && joint.index === index ? joins * carried[other]!.at(-1)! : 0), 0);
      return gathered;
    });
  }
  return {
    falls,
    lines: lines.map((line, river) => line.map((point, index) => {
      const near = carried[river]!.slice(Math.max(0, index - over), index + over + 1);
      const flow = near.reduce((sum, one) => sum + one, 0) / near.length;
      return { ...point, half: point.half * flow ** widens, deep: point.deep * flow ** deepens };
    })),
  };
}
