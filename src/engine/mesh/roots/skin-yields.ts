/** @central How far the skin of the roots may give way when it is drawn finer than it is kept. Bare rock takes the full relief of cave-ground. Whatever people made or wrote on stays exactly where it was measured: the rooms, the words on the wall, the windows, the hotel, the door into the caves, and stones cut by hand. Up on the plateau the land takes over and the skin must meet it. */
import { givesWay, metresToNearest } from '../../math/gives-way.ts';
import { distanceBetween } from '../../math/vec3.ts';
import { hotelAir } from '../../world/hotel/hotel-hollow.ts';
import { clueOnRoot, ROOT_CLUE } from '../../world/clues/clue-walls.ts';
import { FAR_TEMPLE } from '../../world/roots/far-temple.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import type { RootPlan, Spot } from '../../world/roots/root-plan.ts';
import { roomHolding } from '../../world/roots/rooms.ts';
import { WALL_WINDOW_FLOATS } from './wall-windows.ts';

export const SKIN_YIELDS = { door: [6, 16], clue: [1, 3], windows: { within: [3, 5], cell: 6 }, rooms: 2.5, under: [40, 16], temple: [8, 11], hotel: [1, 6] } as const;

const Y = SKIN_YIELDS;
const HELD = [0, 1] as const;

const windowsAt = (windows: Float32Array): readonly Spot[] =>
  Array.from({ length: windows.length / WALL_WINDOW_FLOATS }, (_, index) => [...windows.subarray(index * WALL_WINDOW_FLOATS, index * WALL_WINDOW_FLOATS + 3)] as unknown as Spot);

export function skinYields(plan: RootPlan, windows: Float32Array): (spot: Spot) => number {
  const clue = clueOnRoot(plan).at;
  return givesWay([
    { metresTo: ([, y]) => GORGE.rim - y, within: [Y.under[1], Y.under[0]] },
    { metresTo: (spot) => (roomHolding(plan.rooms, spot, Y.rooms) ? 0 : Infinity), within: HELD },
    { metresTo: ([x, , z]) => Math.hypot(x - FAR_TEMPLE.at[0], z - FAR_TEMPLE.at[1]), within: Y.temple },
    { metresTo: (spot) => distanceBetween(spot, plan.pass), within: Y.door },
    { metresTo: (spot) => distanceBetween(spot, clue) - ROOT_CLUE.reach, within: Y.clue },
    { metresTo: metresToNearest(windowsAt(windows), Y.windows.cell), within: Y.windows.within },
    { metresTo: (spot) => -hotelAir(...spot), within: Y.hotel },
  ]);
}
