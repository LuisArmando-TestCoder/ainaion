/** @central How far the skin of the roots may give way when it is drawn finer than it is kept. Bare rock takes the full relief of cave-ground. Whatever people made or wrote on stays exactly where it was measured: the rooms, the words on the wall, the windows, the hotel, the door into the caves, and stones cut by hand. Up on the plateau the land takes over and the skin must meet it. */
import { smoothstep } from '../../math/smoothstep.ts';
import { hotelAir } from '../../world/hotel/hotel-hollow.ts';
import { clueOnRoot, ROOT_CLUE } from '../../world/clues/clue-walls.ts';
import { FAR_TEMPLE } from '../../world/roots/far-temple.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import type { RootPlan, Spot } from '../../world/roots/root-plan.ts';
import { roomHolding } from '../../world/roots/rooms.ts';
import { WALL_WINDOW_FLOATS } from './wall-windows.ts';

export const SKIN_YIELDS = { door: [6, 16], clue: [1, 3], windows: { within: [3, 5], cell: 6 }, rooms: 2.5, under: [40, 16], temple: [8, 11], hotel: [1, 6] } as const;

const Y = SKIN_YIELDS;
const metresTo = ([x, y, z]: Spot, [a, b, c]: Spot): number => Math.hypot(x - a, y - b, z - c);

function offWindows(windows: Float32Array): (spot: Spot) => number {
  const { cell, within } = Y.windows;
  const cells = new Map<string, Spot[]>();
  for (let at = 0; at < windows.length; at += WALL_WINDOW_FLOATS) {
    const place: Spot = [windows[at]!, windows[at + 1]!, windows[at + 2]!];
    const key = place.map((metres) => Math.floor(metres / cell)).join();
    cells.set(key, [...(cells.get(key) ?? []), place]);
  }
  return (spot) => {
    const [i, j, k] = spot.map((metres) => Math.floor(metres / cell)) as unknown as Spot;
    let least = Infinity;
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (let c = k - 1; c <= k + 1; c++) {
      for (const place of cells.get(`${a},${b},${c}`) ?? []) least = Math.min(least, metresTo(spot, place));
    }
    return smoothstep(...within, least);
  };
}

export function skinYields(plan: RootPlan, windows: Float32Array): (spot: Spot) => number {
  const byWindows = offWindows(windows);
  const clue = clueOnRoot(plan).at;
  return (spot) => {
    if (spot[1] > GORGE.rim - Y.under[1] || roomHolding(plan.rooms, spot, Y.rooms)) return 0;
    const underRim = 1 - smoothstep(GORGE.rim - Y.under[0], GORGE.rim - Y.under[1], spot[1]);
    return underRim * smoothstep(...Y.temple, Math.hypot(spot[0] - FAR_TEMPLE.at[0], spot[2] - FAR_TEMPLE.at[1])) * smoothstep(...Y.door, metresTo(spot, plan.pass)) * smoothstep(ROOT_CLUE.reach + Y.clue[0], ROOT_CLUE.reach + Y.clue[1], metresTo(spot, clue)) * byWindows(spot) * smoothstep(...Y.hotel, -hotelAir(...spot));
  };
}
