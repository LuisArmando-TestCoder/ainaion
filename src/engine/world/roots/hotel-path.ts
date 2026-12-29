/** @central The root that leads to the hotel in the wall of the rift. It leaves the way that climbs to the rim, where that way comes past above, dives inside its curve and comes down to the terrace no steeper than a foot can go. The hollow of the hotel is cut round its last metres, so those lie exactly where the hotel expects them. */
import { rounded } from './mycelium.ts';
import type { Root, RootPoint, Spot } from './root-plan.ts';

export const HOTEL_PATH = {
  leaves: [-98, 81, 16],
  through: [[-88, 75, 40], [-92, 67, 70], [-104, 59, 98], [-118, 51.5, 126], [-128, 46.5, 150], [-132.8, 43.4, 166.1], [-138.7, 41.4, 168.3], [-144.9, 39.4, 166.7], [-149.6, 37.2, 162.3], [-152.2, 35, 156], [-152.7, 33.9, 152.3]],
  girth: { from: 4.6, to: 3.3, over: 5 },
  lawn: 0.34,
} as const satisfies Record<string, unknown> & { readonly leaves: Spot; readonly through: readonly Spot[] };

const apart = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function pathToHotel(climb: Root): Root {
  const { leaves, through, girth: { from, to, over }, lawn } = HOTEL_PATH;
  const start = climb.points.reduce((nearest, point) => (apart(point.at, leaves) < apart(nearest.at, leaves) ? point : nearest));
  const top = start.at[1] + start.girth * (climb.lawn ?? 1);
  const first: RootPoint = { at: [start.at[0], top - from * lawn, start.at[2]], girth: from };
  const on = through.map((at, index): RootPoint => ({ at, girth: from + (to - from) * Math.min(1, index / over) }));
  return { kind: 'strand', lawn, points: rounded([first, ...on]) };
}
