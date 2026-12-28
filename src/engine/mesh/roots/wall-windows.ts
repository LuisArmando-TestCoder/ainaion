/** @central Cuts the windows of the wall villages into the very skin of the rift, so none hangs in the air or drowns in stone. A corner of the skin that may hold a window is ranked by dice and by how near the middle of its village it lies, and taken when it is far enough from those already taken and the wall there is even and open to the air. How far the wall stands out and falls back behind the window is measured on its triangles, so the stone of the window shows its face before the wall and is rooted in it. A room is given as much width as its neighbours leave it. */
import { holdsWindow, villagePlaces, villageShare, WALL_VILLAGES } from '../../world/roots/wall-villages.ts';
import { asideOf, roomBetween, WINDOW_SHAPE, type WindowPlace } from '../../world/roots/window-shape.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import type { RootSolid } from './root-mesh.ts';

export const WALL_WINDOW_FLOATS = 12;
export const WALL_WINDOW_FITS = { looks: [5, 6], near: 1.7, open: 5, uneven: 1.5, reach: 6 } as const;

interface Offer extends WindowPlace {
  readonly rank: number;
}

interface Relief {
  readonly standsOut: number;
  readonly fallsBack: number;
  readonly isOpen: boolean;
}

interface Taken extends Offer {
  readonly relief: Relief;
}

const isApart = (one: Spot, other: Spot): boolean => Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]) >= WALL_VILLAGES.apart;
const offStorey = (y: number): number => Math.abs(y / WALL_VILLAGES.storey - Math.round(y / WALL_VILLAGES.storey));
const sizeOf = (share: number): number => 0.8 + 0.5 * share;

type Seen = readonly [aside: number, up: number, out: number];

const seenFrom = ({ at, out }: Offer, [x, y, z]: Spot): Seen => [asideOf({ at, out }, x, z), y - at[1], (x - at[0]) * out[0] + (z - at[2]) * out[1]];

function metresOut([a, b, c]: readonly [Seen, Seen, Seen], aside: number, up: number): number | undefined {
  const whole = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(whole) < 1e-9) return undefined;
  const byB = ((aside - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (up - a[1])) / whole;
  const byC = ((b[0] - a[0]) * (up - a[1]) - (aside - a[0]) * (b[1] - a[1])) / whole;
  return byB < 0 || byC < 0 || byB + byC > 1 ? undefined : a[2] + byB * (b[2] - a[2]) + byC * (c[2] - a[2]);
}

function reliefBehind(offer: Offer, wall: readonly (readonly [Spot, Spot, Spot])[]): Relief {
  const { near, open, reach, looks: [across, tall] } = WALL_WINDOW_FITS;
  const { half, stone, tall: high, sill } = WINDOW_SHAPE;
  const faces = wall.filter(([corner]) => Math.hypot(corner[0] - offer.at[0], corner[1] - offer.at[1], corner[2] - offer.at[2]) < reach).map(([a, b, c]) => [seenFrom(offer, a), seenFrom(offer, b), seenFrom(offer, c)] as const);
  let [standsOut, fallsBack, isOpen] = [0, 0, true];
  for (let column = 0; column < across; column++) for (let row = 0; row < tall; row++) {
    const aside = (column / (across - 1) - 0.5) * 2 * (half + stone) * offer.size;
    const up = (-sill.tall + (row / (tall - 1)) * (high + stone + sill.tall)) * offer.size;
    for (const face of faces) {
      const out = metresOut(face, aside, up);
      if (out === undefined || out < -near || out > open) continue;
      if (out > near) isOpen = false;
      else [standsOut, fallsBack] = [Math.max(standsOut, out), Math.min(fallsBack, out)];
    }
  }
  return { standsOut, fallsBack, isOpen };
}

const isEven = ({ standsOut, fallsBack, isOpen }: Relief): boolean => isOpen && standsOut - fallsBack < WALL_WINDOW_FITS.uneven;

function takenFrom(offered: readonly Offer[], wall: readonly (readonly [Spot, Spot, Spot])[]): readonly Taken[] {
  const taken: Taken[] = [];
  for (const offer of [...offered].sort((one, other) => other.rank - one.rank)) {
    if (taken.length === WALL_VILLAGES.windows) break;
    if (!taken.every(({ at }) => isApart(at, offer.at))) continue;
    const relief = reliefBehind(offer, wall);
    if (isEven(relief)) taken.push({ ...offer, relief });
  }
  return taken;
}

export function cutWindows({ corners, normals, triangles }: Pick<RootSolid, 'corners' | 'normals' | 'triangles'>): Float32Array<ArrayBuffer> {
  const dice = diceOf(WALL_VILLAGES.seed, 3);
  const places = villagePlaces();
  const spotOf = (corner: number): Spot => [corners[corner * 3]!, corners[corner * 3 + 1]!, corners[corner * 3 + 2]!];
  const offers: Offer[][] = places.map(() => []);
  const villageOf = new Int8Array(corners.length / 3).fill(-1);
  for (let corner = 0; corner < villageOf.length; corner++) {
    const spot = spotOf(corner);
    places.forEach((place, village) => {
      const share = villageShare(place, spot);
      if (share <= 0) return;
      villageOf[corner] = village;
      if (!holdsWindow(spot, normals[corner * 3 + 1]!)) return;
      const [x, z] = [normals[corner * 3]!, normals[corner * 3 + 2]!];
      const level = Math.hypot(x, z);
      const rank = share * dice() - 2 * offStorey(spot[1]);
      offers[village]!.push({ at: spot, out: [x / level, z / level], rank, size: sizeOf(dice()) });
    });
  }
  const walls: (readonly [Spot, Spot, Spot])[][] = places.map(() => []);
  for (let at = 0; at < triangles.length; at += 3) {
    const [a, b, c] = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
    const village = Math.max(villageOf[a]!, villageOf[b]!, villageOf[c]!);
    if (village >= 0) walls[village]!.push([spotOf(a), spotOf(b), spotOf(c)]);
  }
  return Float32Array.from(offers.flatMap((offered, village) => {
    const taken = takenFrom(offered, walls[village]!);
    return taken.flatMap((own) => {
      const { at, out, size, relief: { standsOut, fallsBack } } = own;
      return [...at, dice(), ...out, size, standsOut + WINDOW_SHAPE.proud, fallsBack - WINDOW_SHAPE.rooted, ...roomBetween(own, taken.filter((other) => other !== own)), 0];
    });
  }));
}
