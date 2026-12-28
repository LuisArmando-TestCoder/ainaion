/** @central Cuts the windows of the wall villages into the very skin of the rift, so none hangs in the air or drowns in stone. A corner of the skin that may hold a window is ranked by dice and by how near the middle of its village it lies, and taken when it is far enough from those already taken. */
import { holdsWindow, villagePlaces, villageShare, WALL_VILLAGES } from '../../world/roots/wall-villages.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import type { RootSolid } from './root-mesh.ts';

export const WALL_WINDOW_FLOATS = 8;

interface Offer {
  readonly at: Spot;
  readonly out: readonly [x: number, z: number];
  readonly rank: number;
}

const isApart = (one: Spot, other: Spot): boolean => Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]) >= WALL_VILLAGES.apart;
const offStorey = (y: number): number => Math.abs(y / WALL_VILLAGES.storey - Math.round(y / WALL_VILLAGES.storey));

export function cutWindows({ corners, normals }: Pick<RootSolid, 'corners' | 'normals'>): Float32Array<ArrayBuffer> {
  const dice = diceOf(WALL_VILLAGES.seed, 3);
  const places = villagePlaces();
  const offers: Offer[][] = places.map(() => []);
  for (let at = 0; at < corners.length; at += 3) {
    const spot: Spot = [corners[at]!, corners[at + 1]!, corners[at + 2]!];
    places.forEach((place, village) => {
      const share = villageShare(place, spot);
      if (share <= 0 || !holdsWindow(spot, normals[at + 1]!)) return;
      const [x, z] = [normals[at]!, normals[at + 2]!];
      const level = Math.hypot(x, z);
      offers[village]!.push({ at: spot, out: [x / level, z / level], rank: share * dice() - 2 * offStorey(spot[1]) });
    });
  }
  const windows = offers.flatMap((offered) => {
    const taken: Offer[] = [];
    for (const offer of offered.sort((one, other) => other.rank - one.rank)) {
      if (taken.length === WALL_VILLAGES.windows) break;
      if (taken.every(({ at }) => isApart(at, offer.at))) taken.push(offer);
    }
    return taken;
  });
  return Float32Array.from(windows.flatMap(({ at, out }) => [...at, dice(), ...out, 0.8 + 0.5 * dice(), 0]));
}
