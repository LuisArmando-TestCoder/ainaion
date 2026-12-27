/** @central The survey of the planet: where the giants walk, where every rock stands, where the paths run, where the boats lie, and where in the temple the revealing tree has its room: `at` is the floor under its trunk and `free` the metres around it that nothing else stands in. Planning it takes seconds, so the build plans it once for the world that everyone opens and packs it into the page; any other seed is planned while the white room is shown. */
import { keepsOffTrail, type Route } from '../engine/life/index.ts';
import { dot, normalize, type Patient, type Vec3 } from '../engine/math/index.ts';
import { giantRoutePatiently, planetGround } from '../engine/physics/index.ts';
import { type Clearance, besideMount, besideSalt, clearOfGrounds, createPathsPatiently, FIRST_HOME, gardenSites, isOffApproach, isOffMount, isOffSalt, meadowHomeNear, type Mooring, mooringsPatiently, pastureOf, type Path, type Planet, PLANET, type RevealingTree, revealingTreeOf, type Rock, ROCK_NAMES, type RockModel, type Rocks, rocksFrom, planTimberPatiently, type StairSeat, type StrewnRocks, strewRocksPatiently, surfaceRadius, templeOn, type TimberPlan, type TreeSite, treeSiteOn } from '../engine/world/index.ts';

export const TOWERS_KEEP_OFF = { home: 290, gardens: 50 } as const;
const GLADES = { home: 7, glowTree: 24 } as const;

export interface Survey {
  readonly route: readonly Vec3[];
  readonly rocks: StrewnRocks;
  readonly paths: readonly Path[];
  readonly moorings: readonly Mooring[];
  readonly timber: TimberPlan;
  readonly revealingTree?: RevealingTree;
}

export interface Sites {
  readonly home: Vec3;
  readonly tree: TreeSite;
}

export function sitesOn(planet: Planet): Sites {
  const home = meadowHomeNear(FIRST_HOME, pastureOf(planet));
  return { home, tree: treeSiteOn(planet.seed, planetGround(planet)) };
}

export function freeGroundOn(planet: Planet, { home, tree }: Sites, route: Route): Clearance {
  const offTrail = keepsOffTrail(route, PLANET.radius);
  const offGlades = clearOfGrounds(planet, [{ up: home, metres: GLADES.home }, { up: tree.up, metres: GLADES.glowTree }]);
  const offMount = isOffMount(planet.seed);
  const offApproach = isOffApproach(planet.seed);
  const offSalt = isOffSalt(planet.seed);
  return (direction, metres) => offMount(direction, metres) && offSalt(direction, metres) && offApproach(direction, metres) && offGlades(direction, metres) && offTrail(direction, metres);
}

export const landRadius = (planet: Planet, rocks: Rocks) => (direction: Vec3): number => Math.max(surfaceRadius(planet, direction), rocks.topAt(direction));

export function mayTowerOn(planet: Planet, home: Vec3): (up: Vec3) => boolean {
  const kept = [{ up: home, metres: TOWERS_KEEP_OFF.home }, ...gardenSites(planet.seed).map(({ centre }) => ({ up: normalize(centre), metres: TOWERS_KEEP_OFF.gardens }))];
  return (direction) => kept.every(({ up, metres }) => Math.acos(Math.min(1, dot(direction, up))) * PLANET.radius > metres);
}

const besideRocks = (rocks: Rocks): Clearance => (direction, metres) => !rocks.near(direction, metres);

export function* surveyPatiently(planet: Planet, sites: Sites, models: readonly RockModel[]): Patient<Survey> {
  const route = yield* giantRoutePatiently(planet, sites.tree.up);
  const isFree = freeGroundOn(planet, sites, route);
  const strewn = yield* strewRocksPatiently(planet, models, isFree, mayTowerOn(planet, sites.home));
  const rocks = rocksFrom(planet, models, strewn, isFree);
  const offRocks = besideRocks(rocks);
  const offMount = isOffMount(planet.seed);
  const offSalt = isOffSalt(planet.seed);
  const offTree = clearOfGrounds(planet, [{ up: sites.tree.up, metres: GLADES.glowTree }]);
  const paths = yield* createPathsPatiently(planet, { isClear: (direction, metres) => offMount(direction, metres) && offSalt(direction, metres) && offTree(direction, metres) && offRocks(direction, metres), aside: (direction, metres) => rocks.clearOf(besideSalt(planet.seed, besideMount(planet.seed, direction, metres), metres), metres) });
  const moorings = yield* mooringsPatiently(planet, offRocks);
  yield;
  const timber = yield* planTimberPatiently(rocks.all, models, landRadius(planet, rocks), isFree, sites.home);
  const temple = templeOn(planet);
  return { route: route.points, rocks: strewn, paths, moorings, timber, ...(temple ? { revealingTree: revealingTreeOf(temple) } : {}) };
}

interface Reader {
  readonly number: () => number;
  readonly place: () => Vec3;
  readonly list: <Item>(item: () => Item) => readonly Item[];
}

function readerOf(numbers: Float64Array): Reader {
  let at = 0;
  const number = (): number => numbers[at++]!;
  return { number, place: () => [number(), number(), number()], list: (item) => Array.from({ length: number() }, item) };
}

const listed = <Item>(items: readonly Item[], numbersOf: (item: Item) => readonly number[]): number[] => [items.length, ...items.flatMap(numbersOf)];

const rockNumbers = ({ kind, model, foot, up, ahead, aside, size, reach, top, own }: Rock): readonly number[] => [ROCK_NAMES.indexOf(kind), model, ...foot, ...up, ...ahead, ...aside, size, reach, top, own];

const rockFrom = ({ number, place }: Reader): Rock => ({ kind: ROCK_NAMES[number()]!, model: number(), foot: place(), up: place(), ahead: place(), aside: place(), size: number(), reach: number(), top: number(), own: number() });

const seatNumbers = ({ rock, bearing, hand, treads }: StairSeat): readonly number[] => [rock, bearing, hand, treads];

export function packSurvey({ route, rocks, paths, moorings, timber, revealingTree }: Survey): Uint8Array {
  const numbers = Float64Array.from([
    ...listed(route, (point) => point),
    ...listed(rocks, (tier) => listed(tier, rockNumbers)),
    ...listed(paths, ({ points, metres }) => [metres, ...listed(points, (point) => point)]),
    ...listed(moorings, ({ up, bow }) => [...up, ...bow]),
    ...listed(timber.stairs, seatNumbers),
    ...listed(timber.bridges, ({ from, to, rocks: ends }) => [...from, ...to, ...ends]),
    ...listed(timber.lastCanyon ? [timber.lastCanyon] : [], ({ rock, at, facing }) => [rock, ...at, ...facing]),
    ...listed(revealingTree ? [revealingTree] : [], ({ at, up, free }) => [...at, ...up, free]),
  ]);
  return new Uint8Array(numbers.buffer);
}

export function unpackSurvey(bytes: Uint8Array): Survey {
  const reader = readerOf(new Float64Array(bytes.slice().buffer));
  const { number, place, list } = reader;
  const survey: Survey = {
    route: list(place),
    rocks: list(() => list(() => rockFrom(reader))),
    paths: list(() => ({ metres: number(), points: list(place) })),
    moorings: list(() => ({ up: place(), bow: place() })),
    timber: { stairs: list(() => ({ rock: number(), bearing: number(), hand: number() > 0 ? 1 : -1, treads: number() })), bridges: list(() => ({ from: place(), to: place(), rocks: [number(), number()] as const })), lastCanyon: list(() => ({ rock: number(), at: place(), facing: place() }))[0] },
  };
  const [revealingTree] = list((): RevealingTree => ({ at: place(), up: place(), free: number() }));
  return revealingTree ? { ...survey, revealingTree } : survey;
}
