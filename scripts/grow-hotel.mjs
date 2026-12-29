/** @central Grows the hotels in the walls of the rift again, after a recipe, their rooms or a wall have changed, and keeps what grew: `node scripts/grow-hotel.mjs`. */
import { writeFile } from 'node:fs/promises';
import { growHotel } from '../src/engine/world/hotel/hotel-growing.ts';
import { HOTEL_NAMES } from '../src/engine/world/hotel/hotel-measures.ts';

const FILE = new URL('../src/engine/world/hotel/hotel-grown.ts', import.meta.url);
const HEADER = "/** @central The hotels as they grew in the walls of the rift: the cells of each, the doorways between them and its windows. Written by scripts/grow-hotel.mjs; hotel-plan.ts reads it. */\nimport type { Burrow } from '../burrow/index.ts';\nimport type { HotelName } from './hotel-measures.ts';";
const written = (name) => {
  const parts = Object.entries(growHotel(name)).map(([part, all]) => `    ${part}: [\n${all.map((one) => `      ${JSON.stringify(one)},\n`).join('')}    ],\n`);
  return `  ${name}: {\n${parts.join('')}  },\n`;
};
await writeFile(FILE, `${HEADER}\n\nexport const HOTEL_GROWN: Readonly<Record<HotelName, Burrow>> = {\n${HOTEL_NAMES.map(written).join('')}};\n`);
