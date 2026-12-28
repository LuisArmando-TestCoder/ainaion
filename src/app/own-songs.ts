/** @central Where on Voluna O's own songs belong: one in the rift, from under its rim down to the great cave, and one on the grasslands around it. The caves have theirs too, and listening.ts knows them by itself. */
import type { OwnSong } from '../engine/music/index.ts';
import { normalize, type Vec3 } from '../engine/math/index.ts';
import { isInGrassland, isInRift, type PlanetPlan, type RootSpace } from '../engine/world/index.ts';

export type VolunaSong = Exclude<OwnSong, 'caves'>;

export function volunaSongAt(at: Vec3, voluna: PlanetPlan, room: Pick<RootSpace, 'localOf'>): VolunaSong | null {
  if (isInRift(room.localOf(at))) return 'rift';
  return isInGrassland(voluna, normalize(at)) ? 'prairie' : null;
}
