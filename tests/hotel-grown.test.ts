/** @central The hotel that is kept is the one its recipe grows in the wall of the rift as it stands. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Block, Burrow } from '../src/engine/world/burrow/index.ts';
import { growHotel } from '../src/engine/world/hotel/hotel-growing.ts';
import { HOTEL_GROWN } from '../src/engine/world/hotel/hotel-grown.ts';
import { HOTEL_NAMES } from '../src/engine/world/hotel/hotel-measures.ts';

const AGAIN = 'grow it again with node scripts/grow-hotel.mjs';
const placesOf = (blocks: readonly Block[]): readonly number[] => blocks.flatMap(({ low, high }) => [...low, ...high]);
const measuresOf = ({ cells, doorways, windows }: Burrow): readonly number[] => [...placesOf(cells), ...placesOf(doorways), ...windows.flatMap(({ at, fallsBack }) => [...at, fallsBack])];

test('the hotel that is kept is the one that grows', () => {
  for (const name of HOTEL_NAMES) {
    const [kept, grown] = [HOTEL_GROWN[name], growHotel(name)];
    assert.deepEqual(kept.cells.map((cell) => cell.name), grown.cells.map((cell) => cell.name), AGAIN);
    assert.deepEqual(kept.doorways.map(({ from, to }) => [from, to]), grown.doorways.map(({ from, to }) => [from, to]), AGAIN);
    const now = measuresOf(grown);
    assert.ok(measuresOf(kept).every((metres, nth) => Math.abs(metres - now[nth]!) < 1e-6), AGAIN);
  }
});
