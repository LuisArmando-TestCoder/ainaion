/** @central Where the ways of Voluna open. Each way of FOUND_LANDS on Voluna has its outlook here, and the types refuse a way without one. A place the recipe of the planet names is taken from there, and a name the recipe no longer knows is an error at once, so no way is ever dropped from the gallery in silence. The cave opens before the pass under the stone roots, found from their plan. */
import { scale, type Vec3 } from '../engine/math/index.ts';
import { type NamedPlace, type NamedPlaces, plainAt, planRoots, type RootSpace } from '../engine/world/index.ts';
import type { Viewpoint, VolunaWay } from './ways.ts';

const METRES = { overGround: 0.6, beforePass: 12 } as const;

export interface VolunaLand {
  readonly room: Pick<RootSpace, 'localOf' | 'worldOf' | 'inward'>;
  readonly radius: number;
  readonly places: NamedPlaces;
}

export function placeOnVoluna({ up, above }: NamedPlace, { room, radius }: Omit<VolunaLand, 'places'>): Vec3 {
  if (above !== undefined) return scale(up, radius + above);
  const [x, , z] = room.localOf(scale(up, radius));
  return room.worldOf([x, plainAt(x, z) + METRES.overGround, z]);
}

export function volunaOutlooks(land: VolunaLand): Readonly<Record<VolunaWay, () => Viewpoint>> {
  const named = (name: string) => (): Viewpoint => {
    const place = land.places[name];
    if (!place) throw new Error(`Voluna names no place "${name}" for the gallery of ways.`);
    return { at: placeOnVoluna(place, land), toward: place.toward };
  };
  return {
    jungle: named('jungle'),
    'giant-forest': named('giant-forest'),
    prairie: named('prairie'),
    salt: named('salt'),
    cave: () => {
      const [x, y, z] = planRoots().pass;
      return { at: land.room.worldOf([x, y, z - METRES.beforePass]), toward: land.room.inward };
    },
  };
}
