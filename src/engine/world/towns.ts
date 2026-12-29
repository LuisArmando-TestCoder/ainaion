/** @central The small towns of a planet: a few stone cottages round a green, standing where somebody would have settled. A town asks for a clearing, for land that lies low among its hills, level and dry, and for a path close by; it stands off every bridge, and no house stands on a path, on uneven ground or against its neighbour. TOWN_RULES names those rules and answers each for one house, so the tests ask the same ones. A house is a list of parts, the same kind the bridges are built from: the picture draws them and the feet are stopped by them. Its windows are lit in the evening by the lamps every planet has. */
import { hurried, mappedPatiently, type Patient } from '../math/patience.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { type BuiltFrame, type Flat, framedGround, type FramedGround, type Part, prism, rectangle, turned } from './bridges/index.ts';
import { apartIn, type BiomeRules } from './placement-rules.ts';
import { diceOf } from './sanctuary-plan.ts';
import { FULL_TURN } from './turns.ts';

export const TOWNS = {
  most: 4, apart: 300, reach: 34, looksAt: 6, valley: { around: 170, ways: 8 }, open: 0.75, nearPath: 40, offBridges: 45, dry: 3.5,
  houses: [6, 9], ring: [12, 25], tries: 60, offPath: 2.4, gap: 2.2, mostUneven: 1.3,
} as const;

export const HOUSE = {
  long: [3.1, 4.4], wide: [2.5, 3.2], wall: [2.5, 3.1], upper: 2.3, upperShare: 0.4, sill: 0.3, sinks: 2.2, plinth: 0.16,
  eaves: { out: 1.2, in: 0.84, tall: 0.42 }, roof: { ends: 0.05, tall: 2.9 }, chimney: { half: 0.36, over: 0.9 },
  window: { half: 0.36, tall: 1.05, low: 0.95, proud: 0.035, frame: 0.12 }, door: { half: 0.55, tall: 2.05, proud: 0.05 }, step: 0.8,
} as const;

export const TOWN_GREEN: BiomeRules = {
  borders: [],
  elements: { house: { room: { stem: 1, spread: 1, from: 0, to: 1 }, suits: [], keepsFrom: { house: TOWNS.gap - 1 } } },
};

export interface TownLand {
  readonly radius: number;
  readonly seaLevel: number;
  readonly heightAt: (up: Vec3, seed: number) => number;
  readonly openAt: (up: Vec3, seed: number) => number;
  readonly pathMetres: (up: Vec3, seed: number) => number;
  readonly bridgeMetres: (up: Vec3, seed: number) => number;
  readonly waterMetres: (up: Vec3, seed: number) => number;
  readonly along: (seed: number) => readonly (readonly Vec3[])[];
}

export interface House {
  readonly at: Flat;
  readonly turn: number;
  readonly sill: number;
  readonly long: number;
  readonly wide: number;
  readonly tall: number;
  readonly isTall: boolean;
}

export interface Town extends BuiltFrame {
  readonly houses: readonly House[];
  readonly parts: readonly Part[];
  readonly reach: number;
}

export interface TownsOf {
  readonly layPatiently: (seed: number) => Patient<readonly Town[]>;
  readonly townsOf: (seed: number) => readonly Town[];
  readonly groundOf: (seed: number) => FramedGround;
  readonly metresFrom: (up: Vec3, seed: number) => number;
}

const between = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share;
const outlineOf = ({ at, turn, long, wide }: Pick<House, 'at' | 'turn' | 'long' | 'wide'>, more = 0): readonly Flat[] => turned(rectangle(long + more, wide + more), turn).map(([x, z]): Flat => [x + at[0], z + at[1]]);
const reachOfHouse = ({ long, wide }: Pick<House, 'long' | 'wide'>): number => Math.hypot(long, wide);

const metresApart = apartIn(TOWN_GREEN);
const placedHouse = (house: Pick<House, 'long' | 'wide'>): { readonly kind: string; readonly size: number } => ({ kind: 'house', size: reachOfHouse(house) });

interface HouseGround {
  readonly heightAt: (at: Flat) => number;
  readonly pathMetres: (at: Flat) => number;
}

type Plot = Omit<House, 'sill'>;

export const TOWN_RULES: Readonly<Record<string, (house: Plot, others: readonly Plot[], ground: HouseGround) => boolean>> = {
  'stands on level ground': (house, _, { heightAt }) => {
    const heights = outlineOf(house, HOUSE.plinth).map(heightAt);
    return Math.max(...heights) - Math.min(...heights) < TOWNS.mostUneven;
  },
  'leaves the path free': (house, _, { pathMetres }) => [house.at, ...outlineOf(house, HOUSE.plinth)].every((at) => pathMetres(at) > TOWNS.offPath),
  'stands apart from its neighbours': (house, others) => others.every((other) => Math.hypot(house.at[0] - other.at[0], house.at[1] - other.at[1]) > metresApart(placedHouse(house), placedHouse(other))),
};

const keepsEvery = (house: Plot, others: readonly Plot[], ground: HouseGround): boolean => Object.values(TOWN_RULES).every((keeps) => keeps(house, others, ground));

export function houseParts(house: House): readonly Part[] {
  const { at, turn, sill, long, wide, tall } = house;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const spot = (front: number, high: number, side: number): readonly [number, number, number] => [at[0] + front * cos - side * sin, sill + high, at[1] + front * sin + side * cos];
  const box = (front: number, low: number, side: number, half: Flat, high: number, stone: Part['stone'], wish: { readonly grows?: readonly [number, number]; readonly isSoft?: boolean; readonly bevel?: number; readonly showsUnder?: boolean } = {}): Part =>
    prism({ at: spot(front, low, side), plan: turned(rectangle(...half), turn), tall: high, stone, seen: 'whole', ...wish });
  const { window: pane, door, eaves, roof, chimney } = HOUSE;
  const roofFrom = tall - 0.05;
  const windowOn = (front: number, low: number, side: number, isEnd: boolean): readonly Part[] => {
    const half = (more: number, proud: number): Flat => (isEnd ? [proud, pane.half + more] : [pane.half + more, proud]);
    return [
      box(front, low - pane.frame, side, half(pane.frame, pane.proud), pane.tall + 2 * pane.frame, 'dressed', { isSoft: true }),
      box(front, low, side, half(0, pane.proud * 1.6), pane.tall, 'pane', { isSoft: true }),
    ];
  };
  const storeys = house.isTall ? [pane.low, pane.low + HOUSE.upper] : [pane.low];
  const windows = storeys.flatMap((low, storey) => [
    ...[-0.55, 0.55].flatMap((share) => windowOn(share * long, low, wide, false)),
    ...(storey > 0 ? windowOn(0, low, wide, false) : []),
    ...[-0.5, 0.5].flatMap((share) => windowOn(share * long, low, -wide, false)),
    ...[-1, 1].flatMap((end) => windowOn(end * long, low, 0, true)),
  ]);
  return [
    box(0, -HOUSE.sinks, 0, [long + HOUSE.plinth, wide + HOUSE.plinth], HOUSE.sinks, 'bossed'),
    box(0, 0, 0, [long, wide], tall, 'ashlar'),
    box(0, roofFrom, 0, [long, wide], eaves.tall, 'slate', { grows: [eaves.out, eaves.in], showsUnder: true }),
    box(0, roofFrom + eaves.tall, 0, [long * eaves.in, wide * eaves.in], roof.tall, 'slate', { grows: [1, roof.ends] }),
    box(long * 0.42, roofFrom + eaves.tall, wide * 0.1, [chimney.half, chimney.half], roof.tall * 0.72 + chimney.over, 'dressed'),
    box(0, 0, wide, [door.half + pane.frame, door.proud], door.tall + pane.frame, 'dressed', { isSoft: true }),
    box(0, 0, wide, [door.half, door.proud * 1.5], door.tall, 'iron', { isSoft: true }),
    box(0, -HOUSE.sinks, wide + HOUSE.step / 2 + HOUSE.plinth, [door.half * 1.5, HOUSE.step / 2], HOUSE.sinks - HOUSE.sill / 2, 'paving'),
    ...windows,
  ];
}

export function townsIn({ radius, seaLevel, heightAt, openAt, pathMetres, bridgeMetres, waterMetres, along }: TownLand): TownsOf {
  const moved = (up: Vec3, toward: Vec3, metres: number): Vec3 => normalize(add(scale(up, radius), scale(toward, metres)));
  const valleyDepth = (up: Vec3, east: Vec3, seed: number): number => {
    const north = cross(up, east);
    const rim = Array.from({ length: TOWNS.valley.ways }, (_, way) => {
      const turn = (way / TOWNS.valley.ways) * FULL_TURN;
      return heightAt(moved(up, add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn))), TOWNS.valley.around), seed);
    });
    return rim.reduce((sum, height) => sum + height, 0) / rim.length - heightAt(up, seed);
  };
  const settle = (up: Vec3, ahead: Vec3, seed: number, own: number): Town | undefined => {
    const aside = cross(ahead, up);
    const directionOf = ([x, z]: Flat): Vec3 => normalize(add(scale(up, radius), add(scale(ahead, x), scale(aside, z))));
    const floor = heightAt(up, seed);
    const foot = scale(up, radius + floor);
    const levelAt = (at: Flat): number => dot(sub(scale(directionOf(at), radius + heightAt(directionOf(at), seed)), foot), up);
    const ground: HouseGround = { heightAt: levelAt, pathMetres: (at) => pathMetres(directionOf(at), seed) };
    const dice = diceOf(seed + own, 733);
    const wanted = Math.round(between(TOWNS.houses, dice()));
    const plots = Array.from({ length: TOWNS.tries }).reduce<readonly Plot[]>((stood) => {
      const [angle, out, leans, long, wide, wall, storeys] = Array.from({ length: 7 }, dice) as [number, number, number, number, number, number, number];
      if (stood.length >= wanted) return stood;
      const turn = angle * FULL_TURN;
      const away = between(TOWNS.ring, out);
      const isTall = storeys < HOUSE.upperShare;
      const plot: Plot = { at: [Math.cos(turn) * away, Math.sin(turn) * away], turn: turn + Math.PI / 2 + (leans - 0.5) * 0.5, long: between(HOUSE.long, long), wide: between(HOUSE.wide, wide), tall: between(HOUSE.wall, wall) + (isTall ? HOUSE.upper : 0), isTall };
      return keepsEvery(plot, stood, ground) ? [...stood, plot] : stood;
    }, []);
    if (plots.length < TOWNS.houses[0]) return undefined;
    const houses = plots.map((plot): House => ({ ...plot, sill: Math.max(...outlineOf(plot, HOUSE.plinth).map(levelAt)) + HOUSE.sill / 2 }));
    return { foot, up, ahead, aside, houses, parts: houses.flatMap(houseParts), reach: TOWNS.reach };
  };
  const kept = new Map<number, readonly Town[]>();
  function* layPatiently(seed: number): Patient<readonly Town[]> {
    const known = kept.get(seed);
    if (known) return known;
    const spots = along(seed).flatMap((path) => path.filter((_, index) => index % TOWNS.looksAt === 0).map((up, index, all) => ({ up, ahead: normalize(tangentPart(sub(all[index + 1] ?? all[index - 1] ?? [1, 0, 0], up), up)) })));
    const worthy = (yield* mappedPatiently(spots, ({ up, ahead }) => {
      const isSuch = openAt(up, seed) > TOWNS.open && heightAt(up, seed) > seaLevel + TOWNS.dry && bridgeMetres(up, seed) > TOWNS.offBridges && waterMetres(up, seed) > TOWNS.reach;
      return isSuch ? [{ up, ahead, worth: valleyDepth(up, ahead, seed) }] : [];
    }, 16)).flat().toSorted((one, other) => other.worth - one.worth);
    const towns: Town[] = [];
    for (const [index, { up, ahead }] of worthy.entries()) {
      if (towns.length >= TOWNS.most) break;
      if (towns.some((town) => distanceBetween(town.up, up) * radius < TOWNS.apart)) continue;
      const town = settle(up, ahead, seed, index);
      if (town) towns.push(town);
      yield;
    }
    kept.set(seed, towns);
    return towns;
  }
  const townsOf = (seed: number): readonly Town[] => kept.get(seed) ?? hurried(layPatiently(seed));
  return {
    layPatiently,
    townsOf,
    groundOf: (seed) => framedGround(townsOf(seed)),
    metresFrom: (up, seed) => townsOf(seed).reduce((least, town) => Math.min(least, distanceBetween(town.up, up) * radius), Infinity),
  };
}
