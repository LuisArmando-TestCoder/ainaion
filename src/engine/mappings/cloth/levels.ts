/** @central How much of a cloth is worked out, by how wide a pixel is on it and never by how many metres away it is. The finest net whose squares are still seen is moved. The next one has a quarter of the points, and the one after it takes the same net in longer small steps and lets its layers pass through each other; a still coarser net cannot go round an arm. That last one `stays` for twice as far, and past it the cloth is only carried along. A level is left a little later than it was entered, so a cloth at the border does not go back and forth. `sharedPixels` lets many cloths live within one budget: while together they ask for too much, the one that is seen smallest goes a level down. */
import { CLOTH_NET } from './net.ts';

export const CLOTH_LEVELS = { seen: 4, holdsOn: 1.25, stays: 1, inside: 0.98, seconds: [1 / 600, 1 / 360, 1 / 240], layersApart: [true, true, false], eases: 7 } as const;

export const CARRIED = CLOTH_NET.levels;

export function levelFor(cell: number, pixel: number, before?: number): number {
  const levelAt = (width: number): number => {
    const halved = Math.max(0, Math.ceil(Math.log2((width * CLOTH_LEVELS.seen) / cell)));
    return halved < CARRIED ? halved : CARRIED - Number(halved < CARRIED + CLOTH_LEVELS.stays);
  };
  const wanted = levelAt(pixel);
  if (before === undefined || wanted === before) return wanted;
  return wanted > before ? Math.max(before, levelAt(pixel / CLOTH_LEVELS.holdsOn)) : wanted;
}

const widestFor = (cell: number, level: number): number => (cell * 2 ** (level < CARRIED ? level : CARRIED + CLOTH_LEVELS.stays)) / CLOTH_LEVELS.seen;

export interface SeenCloth {
  readonly cell: number;
  readonly work: readonly number[];
  readonly pixel: number;
}

export function sharedPixels(cloths: readonly SeenCloth[], most: number): readonly number[] {
  const levels = cloths.map(({ cell, pixel }) => levelFor(cell, pixel));
  const workOf = (index: number): number => cloths[index]!.work[levels[index]!] ?? 0;
  let all = levels.reduce((sum, _, index) => sum + workOf(index), 0);
  while (all > most) {
    const smallest = cloths.reduce((least, { cell, pixel }, index) => (workOf(index) > 0 && (least < 0 || (cell * 2 ** levels[index]!) / pixel < (cloths[least]!.cell * 2 ** levels[least]!) / cloths[least]!.pixel) ? index : least), -1);
    if (smallest < 0) break;
    all -= workOf(smallest);
    levels[smallest]! += 1;
    all += workOf(smallest);
  }
  return cloths.map(({ cell, pixel }, index) => (levels[index]! > levelFor(cell, pixel) ? widestFor(cell, levels[index]!) * CLOTH_LEVELS.inside : pixel));
}
