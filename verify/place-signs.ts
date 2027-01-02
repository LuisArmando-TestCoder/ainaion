/** @central What must be near whoever picks a place of the menu, so that no place is ever only a name. Each entry of the menu has one sign, read from the world itself and never from the finder that led there, and the types refuse a place without one. `HAPPENINGS` are the entries that bring something to the being or set it going, and not places on the map. scripts/verify-lands.mjs picks every entry in the real page and asks these signs, and tests/menu-lands.test.ts asks them of every landmark of Voluna. */
import type { CheatPlace } from '../src/app/cheats.ts';
import type { CaveLandmarks, DebugState, RootLandmarks } from '../src/app/debug-handle.ts';
import { sitesOn, type Survey } from '../src/app/survey.ts';
import { SWIM } from '../src/engine/anim/index.ts';
import { length, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { biomeAt, caveSpace, chamberNamed, GREAT_CAVE, HOTELS, streetPostsOn, directionIn, gardenSites, heightOf, inPillarField, isInRift, isPlace, type Landmark, type NamedPlaces, type Place, PLACES, type Planet, PLANET, type PlanetPlan, ringAround, ROOM_PLACES, type RoomPlace, rootSpace, surfaceRadius, templeOn } from '../src/engine/world/index.ts';
import { DOLINE, FAR_CAVE, STONE_BOAT } from '../src/engine/world/roots/far-cave.ts';
import { FAR_TEMPLE } from '../src/engine/world/roots/far-temple.ts';
import { LIGHT_TREE } from '../src/engine/world/roots/light-tree.ts';
import { deepWishes } from '../src/engine/world/deep-places.ts';
import { groveAt } from '../src/engine/world/forest.ts';
import { sanctuariesOf } from '../src/engine/world/sanctuary-site.ts';
import { sierrasOf } from '../src/engine/world/sierra.ts';
import { countryAt, HABITAT, type WoodName } from '../src/engine/world/woodland/habitats.ts';
import { risesAt } from '../src/engine/world/woodland/thicket.ts';

export const HAPPENINGS = ['sky-fall', 'whale-rays', 'ships', 'ship-formation', 'ship-stunt', 'ship-crash', 'great-ship', 'medusas', 'evening', 'little-giant'] as const satisfies readonly CheatPlace[];
export type Happening = (typeof HAPPENINGS)[number];
export type LandPlace = Exclude<CheatPlace, Happening>;
export type Sign = (at: Vec3) => boolean;

export const NEAR = { aloft: 100, ground: 14, wood: 12, garden: 60, ruins: 90, tree: 200, scenery: 130, temple: 50, sierra: 190, path: 8, boat: 14, bridge: 20, fall: 50, river: 34, chalet: 60, room: 9, airship: 1400, portal: 14, creature: 60, giant: 140, wings: 120, cave: 30, gallery: 40, rift: 80, lake: 60, sea: 110, thicket: 14, named: 20, hall: 13, street: 14, dome: 42, hotel: 10, skylight: 62, 'blue-tree': 75, shrine: 16, hull: 42, worms: 40, tunnel: 30 } as const;
const INSIDE = { wood: 5, coast: 5, grove: 0.3, thicket: 0.1, peak: 60 } as const;
const WORM_GALLERY = { half: 15, tall: 18 } as const;
const NO_BOUNDS = { min: [0, 0, 0], max: [0, 0, 0] } as const;
const LOOKS = { rings: 5, bearings: 16 } as const;

const isIn = <Name extends string>(names: readonly Name[], name: string): name is Name => names.some((each) => each === name);
export const isHappening = (place: CheatPlace): place is Happening => isIn(HAPPENINGS, place);

const spotsWithin = (up: Vec3, metres: number, radius: number): readonly Vec3[] =>
  [up, ...Array.from({ length: LOOKS.rings }, (_, ring) => ringAround(up, (((ring + 1) * metres) / LOOKS.rings) * (PLANET.radius / radius), LOOKS.bearings)).flat()];

export type VolunaPlace = Landmark | RoomPlace | 'jungle' | 'giant-forest' | 'prairie' | 'salt';
export type TerraPlace = Place | 'garden' | 'pillars' | 'ruins' | 'wood' | 'canyon' | 'mountain' | 'temple' | 'sierra' | 'sand-grass' | 'path' | 'boat' | 'stairs' | 'glider' | 'tree' | 'temple-hall' | 'drowned-street';
export type SeenPlace = Exclude<LandPlace, VolunaPlace | TerraPlace>;

export function volunaSigns({ recipe, seed }: PlanetPlan, named: NamedPlaces): Readonly<Record<VolunaPlace, Sign>> {
  const { radius } = recipe.shape;
  const heightAt = heightOf(recipe);
  const height = (up: Vec3): number => heightAt(...scale(up, radius), seed);
  const near = (at: Vec3, metres: number, isSuch: (up: Vec3) => boolean): boolean => spotsWithin(normalize(at), metres, radius).some(isSuch);
  const closeTo = (at: Vec3, places: readonly Vec3[], metres: number): boolean => places.some((place) => distanceBetween(normalize(at), normalize(place)) * radius < metres);
  const within = (wood: WoodName, up: Vec3): number => HABITAT[wood].inside!(countryAt(up, radius, seed));
  const isLake = (up: Vec3): boolean => recipe.cover.salt.some(({ measure }) => measure(up, seed) > 0.5);
  const isSea = (up: Vec3): boolean => isLake(up) || height(up) < recipe.terrain.seaLevel;
  const inWood = (wood: WoodName): Sign => (at) => within(wood, normalize(at)) > INSIDE.wood;
  const bridge = (...levels: readonly string[]): Sign => (at) => recipe.trails!.bridgesOf(seed).some(({ up, long, level }) => levels.includes(level.name) && closeTo(at, [up], long + NEAR.bridge * (level.name === 'fortress' ? 3 : 1)));
  const lines = recipe.rivers!.netOf(seed).lines.map((line) => line.map(({ at }) => directionIn(recipe.rivers!.country, at)));
  const byNamed = (name: string): Sign => (at) => closeTo(at, named[name] ? [named[name].up] : [], NEAR.named);
  return {
    jungle: byNamed('jungle'),
    'giant-forest': byNamed('giant-forest'),
    prairie: (at) => (recipe.grasslands?.measure(normalize(at), seed) ?? 0) > 0,
    salt: (at) => near(at, NEAR.lake, isLake),
    fortress: bridge('fortress'),
    'stone-bridge': bridge('stone'),
    'arched-bridge': bridge('arched'),
    'railed-bridge': bridge('railed'),
    'plank-bridge': bridge('planks'),
    waterfall: (at) => recipe.rivers!.fallsOf(seed).some(({ lip, drop }) => closeTo(at, [lip], NEAR.fall + 2 * drop)),
    spring: (at) => closeTo(at, lines.map((line) => line[0]!), NEAR.river),
    river: (at) => closeTo(at, lines.flat(), NEAR.river),
    estuary: (at) => closeTo(at, lines.flat(), NEAR.river) && near(at, NEAR.sea, isSea),
    chalet: (at) => closeTo(at, [recipe.chalet!.chaletOf(seed)!.up], NEAR.chalet),
    airship: (at) => closeTo(at, [recipe.airship!.airshipOf(seed).up], NEAR.airship),
    ...(Object.fromEntries(ROOM_PLACES.map((room) => [room, (at: Vec3) => closeTo(at, [recipe.airship!.roomsOf(seed)[room].up], NEAR.named)])) as Readonly<Record<RoomPlace, Sign>>),
    'golden-valley': inWood('golden valley'),
    'autumn-crown': inWood('autumn crown'),
    'misty-coast': (at) => within('misty coast', normalize(at)) > INSIDE.coast && near(at, NEAR.lake, isLake),
    thicket: (at) => near(at, NEAR.thicket, (up) => {
      const [x, y, z] = scale(up, radius);
      return risesAt({ x, y, z }) > INSIDE.thicket;
    }),
    peak: (at) => height(normalize(at)) > INSIDE.peak,
  };
}

export function terraSigns(planet: Planet, { rocks, paths, moorings, timber }: Survey): Readonly<Record<TerraPlace, Sign>> {
  const { seed } = planet;
  const closeTo = (at: Vec3, places: readonly Vec3[], metres: number): boolean => places.some((place) => distanceBetween(normalize(at), normalize(place)) * PLANET.radius < metres);
  const near = (at: Vec3, metres: number, isSuch: (up: Vec3) => boolean): boolean => spotsWithin(normalize(at), metres, PLANET.radius).some(isSuch);
  const ground = (place: Place): Sign => (at) => near(at, NEAR.ground, (up) => isPlace(planet, place, up, SWIM.depth));
  const { tree } = sitesOn(planet);
  const strewn = rocks.flat();
  const rocksOf = (kind: (typeof strewn)[number]['kind']): Sign => (at) => closeTo(at, strewn.filter((rock) => rock.kind === kind).map(({ up }) => up), NEAR.scenery);
  const steps = paths.flatMap(({ points }) => points);
  const landAt = (at: Vec3): ReturnType<typeof biomeAt> => {
    const up = normalize(at);
    return biomeAt(scale(up, surfaceRadius(planet, up)), up, seed);
  };
  const temple = templeOn(planet);
  return {
    ...(Object.fromEntries(PLACES.map((place) => [place, ground(place)])) as Readonly<Record<Place, Sign>>),
    garden: (at) => closeTo(at, gardenSites(seed).map(({ centre }) => centre), NEAR.garden),
    pillars: (at) => near(at, NEAR.ground, (up) => inPillarField(up, seed)),
    ruins: (at) => closeTo(at, sanctuariesOf(seed).map(({ up }) => up), NEAR.ruins),
    wood: (at) => groveAt(normalize(at), seed) > INSIDE.grove,
    canyon: rocksOf('mesa'),
    mountain: rocksOf('bluff'),
    temple: (at) => temple !== null && temple !== undefined && closeTo(at, [temple.up], NEAR.temple),
    sierra: (at) => closeTo(at, sierrasOf(seed).map(({ up }) => up), NEAR.sierra),
    path: (at) => closeTo(at, steps, NEAR.path) && landAt(at).meadow > 0.5,
    'sand-grass': (at) => closeTo(at, steps, NEAR.path) && landAt(at).sand > 0.5,
    boat: (at) => closeTo(at, moorings.map(({ up }) => up), NEAR.boat),
    stairs: (at) => closeTo(at, timber.stairs.map(({ rock }) => strewn[rock]!.up), NEAR.scenery),
    glider: (at) => closeTo(at, timber.lastCanyon ? [timber.lastCanyon.at] : [], NEAR.ground),
    tree: (at) => closeTo(at, [tree.up], NEAR.tree),
    'temple-hall': (at) => temple !== null && temple !== undefined && distanceBetween(at, temple.shrine.floor) < NEAR.hall,
    'drowned-street': (at) => closeTo(at, streetPostsOn(planet).map(({ direction }) => direction), NEAR.street),
  };
}

export interface Seen {
  readonly state: Pick<DebugState, 'doors' | 'monster' | 'giants' | 'nightwings'>;
  readonly caves: Pick<CaveLandmarks, 'foot' | 'inward' | 'places' | 'gallery'>;
  readonly roots: Pick<RootLandmarks, 'foot' | 'inward'>;
}

export function seenSigns({ state, caves, roots }: Seen): Readonly<Record<SeenPlace, Sign>> {
  const within = (metres: number, at: Vec3, ...places: readonly (Vec3 | undefined)[]): boolean => places.some((place) => place !== undefined && distanceBetween(at, place) < metres);
  const isBeside = (each: readonly { readonly metres: number }[], most: number): boolean => each.some(({ metres }) => metres < most);
  const isByDoor: Sign = (at) => within(NEAR.portal, at, state.doors?.near.origin, state.doors?.far.origin);
  const inCaves = caveSpace(caves, NO_BOUNDS);
  const inRoots = rootSpace(roots);
  const besideIn = (at: Vec3, [x, z]: readonly [number, number], metres: number, low = -Infinity, high = Infinity): boolean => {
    const [here, y, ahead] = inRoots.localOf(at);
    return y > low && y < high && Math.hypot(here - x, ahead - z) < metres;
  };
  const underLand = -100;
  return {
    portal: isByDoor,
    'far-portal': isByDoor,
    monster: () => isBeside([state.monster], NEAR.creature),
    giant: () => isBeside(state.giants, NEAR.giant),
    'giant-climb': () => isBeside(state.giants, NEAR.giant),
    'giant-back': () => isBeside(state.giants, NEAR.giant),
    'whale-back': (at) => length(at) - PLANET.radius > NEAR.aloft,
    nightwings: () => isBeside(state.nightwings, NEAR.wings),
    'nightwing-giant': () => isBeside(state.giants, NEAR.giant) && isBeside(state.nightwings, NEAR.wings),
    cave: (at) => within(NEAR.cave, at, inCaves.worldOf(caves.places[0]!.at)),
    gallery: (at) => within(NEAR.gallery, at, inCaves.worldOf(caves.gallery)),
    'story-dome': (at) => within(NEAR.dome, at, inCaves.worldOf(caves.places.find(({ chamber }) => chamber === chamberNamed('painted'))!.at)),
    hotel: (at) => within(NEAR.hotel, at, ...HOTELS.map(({ site: { sill } }) => inRoots.worldOf(sill))),
    house: (at) => within(NEAR.hotel, at, ...deepWishes(inRoots).house.map(({ stands }) => stands)),
    library: (at) => within(NEAR.room, at, ...deepWishes(inRoots).library.map(({ stands }) => stands)),
    'great-cave': (at) => GREAT_CAVE.skylights.some((hole) => besideIn(at, hole.at, NEAR.skylight, GREAT_CAVE.box.min[1], GREAT_CAVE.box.max[1])),
    'blue-tree': (at) => besideIn(at, LIGHT_TREE.at, NEAR['blue-tree'], -Infinity, underLand),
    'cave-temple': (at) => within(NEAR.shrine, at, inRoots.worldOf([FAR_TEMPLE.at[0], FAR_TEMPLE.floor, FAR_TEMPLE.at[1]])),
    'stone-boat': (at) => besideIn(at, STONE_BOAT.at, NEAR.hull, -Infinity, underLand),
    glowworms: (at) => FAR_CAVE.route.some(({ at: spot, half, tall, floor }) => half < WORM_GALLERY.half && tall < WORM_GALLERY.tall && besideIn(at, spot, NEAR.worms, -Infinity, floor + tall)),
    doline: (at) => besideIn(at, DOLINE.at, DOLINE.radius),
    tunnel: (at) => within(NEAR.tunnel, at, inRoots.chord.start),
    rift: (at) => within(NEAR.rift, at, roots.foot),
    roots: (at) => isInRift(rootSpace(roots).localOf(at)),
  };
}
