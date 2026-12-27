/** @central Where in the world each stone with a clue stands. Every place is found the way a traveller would come upon it from home, so a stone waits beside the way in and faces whoever arrives. The stone beside the fallen ship comes when the ship has fallen. Nothing here counts or remembers what was read. */
import { add, anyPerpendicular, distanceBetween, dot, normalize, type Patient, scale, sub, type Vec3 } from '../engine/math/index.ts';
import { type Arrival, biomeOnGround, type Clearance, type ClueName, type ClueStone, createStoneSolid, type Forest, gardenDoors, type GardenGate, GROUND_MAP, isPlace, type LastCanyon, mossyWoodPatiently, nearestPillarField, nearestPlace, type Path, pathViewNear, type Planet, PLANET, type Mooring, ringAround, type Rocks, ruinPortal, sanctuariesOf, SEA_RADIUS, shoreSideOf, type SierraTrail, sierraViewNear, stoneAt, stoneBeside, surfaceRadius, type Temple, templePlace, type TreeSite, treeViewOn } from '../engine/world/index.ts';

export const CLUE_PLACES = {
  dry: 0.35,
  level: 0.5,
  mostly: 0.9,
  fromFences: [0, 0.6, 1.2, 1.8],
  meadow: { from: 45, rings: 14, apart: 8, opens: [9, 5, 2] },
  beforeGate: 8,
  beforeDoor: 13,
  towardLight: 105,
  nearLight: 40,
  headland: { tried: 4500, height: [0.8, 5], shore: 40, wet: 0.74 },
  temple: { saturnward: [-8, 0.08, 49], arrival: [37, 0.08, -10], court: [9, 2.4, -14] },
} as const;

const GROWS_ON: Readonly<Partial<Record<ClueName, 'meadow' | 'sand' | 'snow'>>> = { firstGrass: 'meadow', friendCame: 'meadow', otherMoons: 'meadow', sevenPlaces: 'sand', earthTooLarge: 'snow', strangeTree: 'snow' };

type AlongTemple = readonly [ahead: number, height: number, aside: number];

export interface ClueLand {
  readonly planet: Planet;
  readonly home: Vec3;
  readonly tree: TreeSite;
  readonly temple: Temple | undefined;
  readonly rocks: Pick<Rocks, 'viewOf'>;
  readonly trails: readonly SierraTrail[];
  readonly fences: { readonly topAt: (direction: Vec3) => number };
  readonly paths: readonly Path[];
  readonly moorings: readonly Mooring[];
  readonly forest: Pick<Forest, 'plotsFrom' | 'treeAt'>;
  readonly lastCanyon: LastCanyon | undefined;
  readonly gardenGate: GardenGate | undefined;
  readonly ruinsWayIn: (from: Vec3) => { readonly at: Vec3; readonly facing: Vec3 } | undefined;
  readonly pathMetres: (direction: Vec3) => number;
  readonly isFree: Clearance;
}

export interface Clues {
  readonly stones: () => readonly ClueStone[];
  readonly topAt: (direction: Vec3) => number;
  readonly isClear: Clearance;
  readonly shipFell: (at: Vec3) => void;
}

const metresBetween = (one: Vec3, other: Vec3): number => Math.acos(Math.min(1, dot(normalize(one), normalize(other)))) * PLANET.radius;
const towards = (from: Vec3, to: Vec3): Arrival => ({ at: from, toward: sub(to, from) });
const nearestFirst = <Place>(places: readonly Place[], from: Vec3, upOf: (place: Place) => Vec3): readonly Place[] => [...places].sort((one, other) => dot(upOf(other), from) - dot(upOf(one), from));

const backFrom = (at: Vec3, facing: Vec3, metres: number): Vec3 => normalize(add(at, scale(facing, -metres / PLANET.radius)));

function onTheWay(from: Vec3, to: Vec3, metresLeft: number): Vec3 {
  const share = metresLeft / metresBetween(from, to);
  return normalize(add(scale(from, share), scale(to, 1 - share)));
}

function nearestHeadland({ planet, home }: ClueLand): Vec3 | undefined {
  const { tried, height: [lowest, highest], shore, wet } = CLUE_PLACES.headland;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const spots = Array.from({ length: tried }, (_, index): Vec3 => {
    const height = 1 - (2 * (index + 0.5)) / tried;
    const ring = Math.sqrt(1 - height * height);
    return [ring * Math.cos(index * golden), height, ring * Math.sin(index * golden)];
  });
  const isHeadland = (spot: Vec3): boolean => {
    const over = surfaceRadius(planet, spot) - SEA_RADIUS;
    if (over < lowest || over > highest) return false;
    const around = ringAround(spot, shore, 16);
    return around.filter((beside) => surfaceRadius(planet, beside) < SEA_RADIUS).length >= wet * around.length;
  };
  return nearestFirst(spots, home, (spot) => spot).find(isHeadland);
}

function* arrivalsPatiently(land: ClueLand): Patient<readonly (readonly [ClueName, Arrival | undefined])[]> {
  const { planet, home, tree, rocks, trails, paths, moorings, forest, gardenGate, ruinsWayIn, lastCanyon } = land;
  const lookingAround = (at: Vec3 | null | undefined): Arrival | undefined => (at ? { at, toward: anyPerpendicular(at) } : undefined);
  const seen = (view: { readonly at: Vec3; readonly toward: Vec3 } | undefined): Arrival | undefined => view && towards(view.at, view.toward);
  const snowOf = (at: Vec3): number => biomeOnGround(planet, normalize(at)).snow;
  const door = gardenDoors(planet.seed).map(({ portal }) => portal).reduce<ReturnType<typeof ruinPortal> | undefined>((best, next) => (!best || snowOf(next.origin) > snowOf(best.origin) ? next : best), undefined);
  const shores = nearestFirst(moorings, home, ({ up }) => up).slice(0, 2).map((boat) => towards(shoreSideOf(planet, boat), boat.up));
  const ruins = nearestFirst(sanctuariesOf(planet.seed), home, ({ up }) => up);
  const intoRuins = (which: number): Arrival | undefined => {
    const wayIn = ruins[which] && ruinsWayIn(ruins[which].up);
    return wayIn && { at: wayIn.at, toward: wayIn.facing };
  };
  const treeView = treeViewOn(planet, tree);
  const onLight = (metresLeft: number): Arrival => towards(onTheWay(treeView, tree.up, metresLeft), tree.up);
  yield;
  const { from, rings, apart, opens } = CLUE_PLACES.meadow;
  const grassy = Array.from({ length: rings }, (_, ring) => ringAround(home, from + ring * apart)).flat().filter((spot) => isPlace(planet, 'grass', spot, 0));
  const meadow = opens.map((metres) => grassy.find((spot) => land.isFree(spot, metres))).find(Boolean);
  yield;
  const wood = yield* mossyWoodPatiently(forest, home);
  const canyon = rocks.viewOf('canyon', home);
  yield;
  const headland = nearestHeadland(land);
  yield;
  return [
    ['earthTooLarge', door && { at: backFrom(normalize(door.origin), scale(door.normal, -1), CLUE_PLACES.beforeDoor), toward: scale(door.normal, -1) }],
    ['theyWillCome', gardenGate && { at: backFrom(gardenGate.at, gardenGate.facing, CLUE_PLACES.beforeGate), toward: gardenGate.facing }],
    ['notAll', seen(canyon)],
    ['starGone', shores[0]],
    ['whatFalls', seen(sierraViewNear(trails, home))],
    ['firstGrass', meadow && { at: meadow, toward: sub(meadow, home) }],
    ['oneLanguage', lookingAround(nearestPillarField(home, planet.seed))],
    ['friendCame', lookingAround(wood)],
    ['anotherDoor', intoRuins(0)],
    ['sevenPlaces', lookingAround(nearestPlace(planet, 'sand', home, 0))],
    ['strangeTree', lookingAround(nearestPlace(planet, 'snow', home, 0, (spot) => metresBetween(spot, tree.up) > 260))],
    ['flatDoors', intoRuins(1)],
    ['compass', lastCanyon && { at: normalize(lastCanyon.at), toward: lastCanyon.facing }],
    ['onlyBlack', shores[1]],
    ['losingWords', onLight(CLUE_PLACES.towardLight)],
    ['noAnswer', onLight(CLUE_PLACES.nearLight)],
    ['littleTime', lookingAround(headland)],
    ['otherMoons', seen(pathViewNear(paths, planet, home, 'meadow'))],
  ];
}

function onTempleGround({ temple }: ClueLand): readonly ClueStone[] {
  if (!temple) return [];
  const { saturnward, arrival, court } = CLUE_PLACES.temple;
  const placed = (clue: ClueName, at: AlongTemple, reader: AlongTemple): ClueStone => stoneAt(clue, templePlace(temple, at), templePlace(temple, reader));
  return [placed('smallMoon', saturnward, [0, 0, 0]), placed('medusasPray', arrival, [60, 0, 0]), placed('otherFace', court, [0, court[1], 0])];
}

export function* placeCluesPatiently(land: ClueLand): Patient<Clues> {
  const radiusAt = (direction: Vec3): number => surfaceRadius(land.planet, direction);
  const isLevel = (direction: Vec3): boolean => ringAround(direction, 1.2, 8).every((spot) => Math.abs(radiusAt(spot) - radiusAt(direction)) < CLUE_PLACES.level);
  const isOffPaths: Clearance = (direction, metres) => land.pathMetres(direction) > Math.min(metres, GROUND_MAP.reach * 0.99);
  const isOffFences = (direction: Vec3): boolean => CLUE_PLACES.fromFences.every((metres) => ringAround(direction, metres).every((spot) => land.fences.topAt(spot) < radiusAt(spot)));
  const fits: Clearance = (direction, metres) => radiusAt(direction) > SEA_RADIUS + CLUE_PLACES.dry && isOffPaths(direction, metres) && isLevel(direction) && land.isFree(direction, metres) && isOffFences(direction);
  const fitsFor = (clue: ClueName): Clearance => {
    const ground = GROWS_ON[clue];
    return ground ? (direction, metres) => biomeOnGround(land.planet, direction)[ground] > CLUE_PLACES.mostly && fits(direction, metres) : fits;
  };
  const beside = (clue: ClueName, arrival: Arrival | undefined): readonly ClueStone[] => {
    const stone = arrival && stoneBeside(clue, arrival, fitsFor(clue), radiusAt);
    return stone ? [stone] : [];
  };
  const arrivals = yield* arrivalsPatiently(land);
  const standing = [...arrivals.flatMap(([clue, arrival]) => beside(clue, arrival)), ...onTempleGround(land)];
  let stones: readonly ClueStone[] = standing;
  let topAt = createStoneSolid(stones);
  let hasFallen = false;
  return {
    stones: () => stones,
    topAt: (direction) => topAt(direction),
    isClear: (direction, metres) => stones.every(({ up }) => distanceBetween(up, direction) * PLANET.radius > metres + 2),
    shipFell: (at) => {
      if (hasFallen) return;
      hasFallen = true;
      stones = [...standing, ...beside('forgiveUs', { at: normalize(at), toward: anyPerpendicular(normalize(at)) })];
      topAt = createStoneSolid(stones);
    },
  };
}
