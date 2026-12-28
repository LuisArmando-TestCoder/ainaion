/** @central Where the places of Voluna are, for the menu and for the ways of the T gallery. Each way of FOUND_LANDS on Voluna has its outlook here, and the types refuse a way without one. A place the recipe names is taken from there, and a name it no longer knows is an error at once. Only the prairie is looked for in the land itself, and a Voluna without one offers no way to it. A landmark is the nearest of its kind, and a kind the world does not hold has no outlook; the menu puts its tile away. The cave opens before the pass under the stone roots, found from their plan. */
import { distanceBetween, normalize, type Patient, scale, type Vec3 } from '../engine/math/index.ts';
import { type Landmark, type Landmarks, type NamedPlace, type NamedPlaces, plainAt, PLANET, type PlanetPlan, type PlanetWoods, planRoots, RIFT, ringAround, type RootSpace, VOLUNA_LANDMARKS } from '../engine/world/index.ts';
import type { Viewpoint, VolunaWay } from './ways.ts';

const METRES = { overGround: 0.6, beforePass: 12 } as const;
const BEFORE_ROOTS = [0, RIFT.sunk + 0.5, 9] as const;
export const FREE_SPOT = { rings: [1, 2, 3, 4, 6, 9, 13], bearings: 12, offWater: 1, offTrunks: 1.4, grown: 16 } as const;

export interface VolunaLand {
  readonly room: Pick<RootSpace, 'localOf' | 'worldOf' | 'inward'>;
  readonly radius: number;
  readonly places: NamedPlaces;
  readonly landmarks: Landmarks;
}

export const isLandmark = (name: string | undefined): name is Landmark => VOLUNA_LANDMARKS.some((each) => each === name);

export function placeOnVoluna({ up, above }: NamedPlace, { room, radius }: Pick<VolunaLand, 'room' | 'radius'>): Vec3 {
  if (above !== undefined) return scale(up, radius + above);
  const [x, , z] = room.localOf(scale(up, radius));
  return room.worldOf([x, plainAt(x, z) + METRES.overGround, z]);
}

const ringOnVoluna = (up: Vec3, metres: number, radius: number): readonly Vec3[] => ringAround(up, (metres * PLANET.radius) / radius, FREE_SPOT.bearings);

export const isFreeSpot = ({ recipe, seed }: PlanetPlan, woods: Pick<PlanetWoods, 'trunkWithin'>, up: Vec3): boolean =>
  (recipe.rivers?.riverAt(up, seed)?.toBank ?? Infinity) > FREE_SPOT.offWater && !woods.trunkWithin(up, FREE_SPOT.offTrunks);

export function freeSpotNear(up: Vec3, radius: number, isFree: (spot: Vec3) => boolean): Vec3 {
  return [up, ...FREE_SPOT.rings.flatMap((metres) => ringOnVoluna(up, metres, radius))].find(isFree) ?? up;
}

export function* landmarksPatiently({ recipe, seed }: PlanetPlan): Patient<Landmarks> {
  const found = recipe.landmarks ? yield* recipe.landmarks(seed) : {};
  return Object.fromEntries(VOLUNA_LANDMARKS.map((name) => [name, found[name] ?? []])) as unknown as Landmarks;
}

type SoughtWay = Extract<VolunaWay, 'prairie'>;
export type VolunaOutlooks = Readonly<Record<Landmark, (from: Vec3) => Viewpoint | undefined> & Record<Exclude<VolunaWay, Landmark | SoughtWay>, () => Viewpoint> & Record<SoughtWay, () => Viewpoint | undefined>>;

export function volunaOutlooks(land: VolunaLand): VolunaOutlooks {
  const seen = (place: NamedPlace): Viewpoint => ({ at: placeOnVoluna(place, land), toward: place.toward });
  const named = (name: string) => (): Viewpoint => {
    const place = land.places[name];
    if (!place) throw new Error(`Voluna names no place "${name}" for the gallery of ways.`);
    return seen(place);
  };
  const nearest = (name: Landmark) => (from: Vec3): Viewpoint | undefined => {
    const here = normalize(from);
    const [first, ...others] = land.landmarks[name];
    return first && seen(others.reduce((best, next) => (distanceBetween(next.up, here) < distanceBetween(best.up, here) ? next : best), first));
  };
  const landmarks = Object.fromEntries(VOLUNA_LANDMARKS.map((name) => [name, nearest(name)])) as Readonly<Record<Landmark, ReturnType<typeof nearest>>>;
  return {
    jungle: named('jungle'),
    'giant-forest': named('giant-forest'),
    prairie: () => (land.places.prairie ? named('prairie')() : undefined),
    salt: named('salt'),
    roots: () => ({ at: land.room.worldOf(BEFORE_ROOTS), toward: land.room.inward }),
    cave: () => {
      const [x, y, z] = planRoots().pass;
      return { at: land.room.worldOf([x, y, z - METRES.beforePass]), toward: land.room.inward };
    },
    ...landmarks,
  };
}
