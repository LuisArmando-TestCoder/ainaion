/** @central A net that towers round the ways through it. It is one of the two halves of a gyroid, grown as limbs and bent by slow noise until no knot repeats another. The ways have the air of the other half: whatever comes near a way is pushed out round it, so the limbs arch over the walker and go by him, and a limb that would still cross a way, or anything else that is kept clear, is left out whole. What then ends in the air is cut back to the next knot, so a limb always runs from hold to hold; it is slimmer toward a knot, because limbs that melt together there swell by themselves. `linkThreads` leads threads that would end in the air on into the nearest limb. The recipe holds every measure and the surroundings hold the place, so this file knows of no place at all. */
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import { gyroidLattice, type Limb } from './gyroid.ts';
import { type Ground, isKeptClear, type Surroundings } from './surroundings.ts';
import { apart, mixed, type Spot, type Thread, type ThreadPoint, type Walked, walkedOn } from './thread.ts';

type Range = readonly [low: number, high: number];

export interface LabyrinthRecipe {
  readonly noise: number;
  readonly cell: number;
  readonly turned: number;
  readonly starts: Spot;
  readonly within: { readonly x: Range; readonly z: Range; readonly up: number };
  readonly grows: { readonly from: number; readonly flat: number; readonly by: number };
  readonly bends: readonly { readonly metres: number; readonly by: number }[];
  readonly bows: number;
  readonly girth: { readonly low: number; readonly high: number; readonly over: Range; readonly uneven: number; readonly atKnots: number; readonly knotReach: number };
  readonly pieces: number;
  readonly anchored: { readonly wall: number; readonly floor: number; readonly away: number };
  readonly clear: { readonly middle: number; readonly pushes: number; readonly keeps: number };
  readonly links: { readonly within: number; readonly pieces: number; readonly turnsBack: number; readonly bends: number; readonly clearOfWays: number };
  readonly level: { readonly steepest: number; readonly lawn: number };
}

type Growing<Part extends keyof LabyrinthRecipe> = Pick<LabyrinthRecipe, Part>;

const wandersBy = ({ noise }: Growing<'noise'>, [x, y, z]: Spot, metres: number, salt: number): Spot => [0, 1, 2].map((axis) => gradientNoise3(x / metres, y / metres, z / metres, noise + salt + axis * 13)) as unknown as Spot;

function bent(recipe: Growing<'noise' | 'grows' | 'bends'>, at: Spot): Spot {
  const [x, y, z] = at;
  const { grows: { from, flat, by }, bends } = recipe;
  const high = Math.max(0, y - from);
  const grown: Spot = [x, y < from ? y : from + high * (flat + by * high), z];
  return bends.reduce((moved: Spot, { metres, by: most }, which): Spot => {
    const way = wandersBy(recipe, at, metres, which * 100);
    return [moved[0] + way[0] * most, moved[1] + way[1] * most * 0.7, moved[2] + way[2] * most];
  }, grown);
}

const placed = ({ turned, cell, starts, grows }: Growing<'turned' | 'cell' | 'starts' | 'grows'>, [u, v, w]: Spot): Spot => {
  const [sin, cos] = [Math.sin(turned), Math.cos(turned)];
  const [x, y, z] = [u * cell, v * cell, w * cell];
  return [starts[0] + x * cos - z * sin, grows.from + starts[1] + y, starts[2] + x * sin + z * cos];
};

function cellsOver({ cell, starts, within: { x, z, up }, grows, bends }: LabyrinthRecipe): readonly [Spot, Spot] {
  const wide = Math.max(...x.flatMap((east) => z.map((north) => Math.hypot(east - starts[0], north - starts[2])))) + bends.reduce((sum, { by }) => sum + by, 0);
  const round = Math.ceil(wide / cell) + 1;
  const tall = Math.ceil(((up - grows.from) / grows.flat - starts[1]) / cell) + 1;
  return [[-round, -1, -round], [round, tall, round]];
}

type Nearest = (at: Spot) => { readonly metres: number; readonly heart: Spot };

function nearestWay({ pushes: square, middle }: LabyrinthRecipe['clear'], walked: readonly Walked[]): Nearest {
  const squares = new Map<string, Spot[]>();
  const keyOf = (i: number, j: number, k: number): string => `${i},${j},${k}`;
  for (const { at, top } of walked) {
    const heart: Spot = [at[0], top + middle, at[2]];
    const key = keyOf(...(heart.map((metres) => Math.floor(metres / square)) as [number, number, number]));
    const kept = squares.get(key);
    if (kept) kept.push(heart);
    else squares.set(key, [heart]);
  }
  return (at) => {
    const [i, j, k] = at.map((metres) => Math.floor(metres / square)) as [number, number, number];
    let nearest = { metres: Infinity, heart: at };
    for (let c = k - 1; c <= k + 1; c++) for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      for (const heart of squares.get(keyOf(a, b, c)) ?? []) {
        const metres = apart(at, heart);
        if (metres < nearest.metres) nearest = { metres, heart };
      }
    }
    return nearest;
  };
}

function pushedOut(pushes: number, at: Spot, nearest: Nearest): Spot {
  const { metres, heart } = nearest(at);
  if (metres >= pushes || metres < 1e-3) return at;
  const to = pushes * Math.sqrt(metres / pushes);
  return [0, 1, 2].map((axis) => heart[axis]! + ((at[axis]! - heart[axis]!) * to) / metres) as unknown as Spot;
}

function girthAt({ noise, girth: { low, high, over, uneven, atKnots, knotReach } }: Growing<'noise' | 'girth'>, [x, y, z]: Spot, toKnot: number): number {
  const own = low + (high - low) * smoothstep(over[0], over[1], y);
  return own * (1 + uneven * gradientNoise3(x / 60, y / 60, z / 60, noise + 71)) * (1 + (atKnots - 1) * smoothstep(knotReach, 0, toKnot));
}

function limbBetween(recipe: LabyrinthRecipe, from: Spot, to: Spot, nearest: Nearest): readonly Spot[] {
  const { bows, pieces, clear } = recipe;
  const metres = apart(from, to);
  const sways = wandersBy(recipe, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], 38, 500);
  const level = 1 - Math.abs(to[1] - from[1]) / metres;
  const bow: Spot = [sways[0] * metres * bows * 2, (level + sways[1]) * metres * bows, sways[2] * metres * bows * 2];
  return Array.from({ length: pieces + 1 }, (_, piece): Spot => {
    const share = piece / pieces;
    const belly = Math.sin(Math.PI * share);
    return pushedOut(clear.pushes, [0, 1, 2].map((axis) => from[axis]! + (to[axis]! - from[axis]!) * share + bow[axis]! * belly) as unknown as Spot, nearest);
  });
}

const isAnchoredIn = ({ intoWall, floorUnder }: Ground, { wall, floor }: LabyrinthRecipe['anchored']) => ([x, y, z]: Spot): boolean => intoWall(x, y, z) > wall || y < floorUnder(x, z) - floor;

interface Grown extends Limb {
  readonly course: readonly Spot[];
}

function withoutLooseEnds(limbs: readonly Grown[], isAnchored: (limb: Grown, end: 'from' | 'to') => boolean): readonly Grown[] {
  let kept = limbs;
  for (;;) {
    const joins = new Map<number, number>();
    for (const { from, to } of kept) for (const knot of [from, to]) joins.set(knot, (joins.get(knot) ?? 0) + 1);
    const held = kept.filter((limb) => (['from', 'to'] as const).every((end) => joins.get(limb[end])! > 1 || isAnchored(limb, end)));
    if (held.length === kept.length) return kept;
    kept = held;
  }
}

function onlyHeldByStone(limbs: readonly Grown[], isAnchored: (limb: Grown, end: 'from' | 'to') => boolean): readonly Grown[] {
  const held = new Set(limbs.flatMap((limb) => (['from', 'to'] as const).filter((end) => isAnchored(limb, end)).map((end) => limb[end])));
  for (let before = -1; before !== held.size;) {
    before = held.size;
    for (const { from, to } of limbs) if (held.has(from) || held.has(to)) held.add(from).add(to);
  }
  return limbs.filter(({ from }) => held.has(from));
}

export function growLabyrinth(recipe: LabyrinthRecipe, ways: readonly Thread[], surroundings: Surroundings, stepped = (y: number): number => y): readonly Thread[] {
  const { within: { x: [west, east], z: [near, far], up }, clear, anchored, pieces, level } = recipe;
  const { intoWall, floorUnder } = surroundings.ground;
  const nearest = nearestWay(clear, walkedOn(ways));
  const isAnchoredAt = isAnchoredIn(surroundings.ground, anchored);
  const isInTheWay = (at: Spot): boolean => {
    const [x, y, z] = at;
    return nearest(at).metres < clear.keeps || y > up || isKeptClear(surroundings, at) || intoWall(x, y, z) > anchored.away || y < floorUnder(x, z) - anchored.away;
  };
  const { knots, limbs } = gyroidLattice(cellsOver(recipe));
  const places = knots.map((knot) => bent(recipe, placed(recipe, knot)));
  const isWithin = ([x, , z]: Spot): boolean => x > west && x < east && z > near && z < far;
  const grown = limbs.filter(({ from, to }) => isWithin(places[from]!) && isWithin(places[to]!)).map((limb): Grown => ({ ...limb, course: limbBetween(recipe, places[limb.from]!, places[limb.to]!, nearest) })).filter(({ course }) => !course.some(isInTheWay) && !course.every(isAnchoredAt));
  const isAnchored = (limb: Grown, end: 'from' | 'to'): boolean => isAnchoredAt(limb.course.at(end === 'from' ? 0 : -1)!);
  return onlyHeldByStone(withoutLooseEnds(grown, isAnchored), isAnchored).map(({ course }): Thread => {
    const [first, last] = [course[0]!, course.at(-1)!];
    const isLevel = Math.abs(last[1] - first[1]) < level.steepest * Math.hypot(last[0] - first[0], last[2] - first[2]);
    const points = course.map((at, piece): ThreadPoint => {
      const share = piece / pieces;
      return { at: isLevel ? [at[0], stepped(at[1]), at[2]] : at, girth: girthAt(recipe, at, Math.min(share, 1 - share)) };
    });
    return { lawn: isLevel ? level.lawn : undefined, points };
  });
}

const isHeldInStone = ({ at }: ThreadPoint, isAnchored: (at: Spot) => boolean, others: readonly Thread[]): boolean =>
  isAnchored(at) || others.some(({ points }) => points.some((point) => apart(point.at, at) < point.girth));

export function linkThreads(recipe: LabyrinthRecipe, threads: readonly Thread[], limbs: readonly Thread[], ways: readonly Thread[], surroundings: Surroundings): readonly Thread[] {
  const { links: { within, pieces, turnsBack, bends, clearOfWays }, clear } = recipe;
  const isAnchored = isAnchoredIn(surroundings.ground, recipe.anchored);
  const walked = walkedOn(ways);
  const isClear = (at: Spot): boolean => !isKeptClear(surroundings, at) && walked.every((way) => apart([way.at[0], way.top + clear.middle, way.at[2]], at) > clearOfWays);
  const places = limbs.flatMap(({ points }) => points);
  return threads.flatMap((thread): readonly Thread[] => {
    const [before, tip] = thread.points.slice(-2) as [ThreadPoint, ThreadPoint];
    if (isHeldInStone(tip, isAnchored, threads.filter((other) => other !== thread))) return [];
    const long = apart(before.at, tip.at);
    const costOf = ({ at }: ThreadPoint): number => {
      const metres = apart(at, tip.at);
      const turn = [0, 1, 2].reduce((sum, axis) => sum + (at[axis]! - tip.at[axis]!) * (tip.at[axis]! - before.at[axis]!), 0) / Math.max(1e-6, metres * long);
      return metres * (1 + turnsBack * (1 - turn));
    };
    const courseTo = (end: ThreadPoint): readonly ThreadPoint[] => {
      const reach = apart(tip.at, end.at) * bends;
      const bend = mixed(before.at, tip.at, 1 + reach / long);
      return Array.from({ length: pieces + 1 }, (_, piece): ThreadPoint => {
        const share = piece / pieces;
        return { at: mixed(mixed(tip.at, bend, share), mixed(bend, end.at, share), share), girth: tip.girth };
      });
    };
    const found = places.filter(({ at }) => apart(at, tip.at) < within).sort((one, other) => costOf(one) - costOf(other)).map(courseTo).find((course) => course.slice(1).every(({ at }) => isClear(at)));
    return found ? [{ lawn: thread.lawn, points: found }] : [];
  });
}
