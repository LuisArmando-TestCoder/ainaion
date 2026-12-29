/** @central Grows the hotel in the wall of the rift again, after its recipe, its rooms or the wall have changed, and keeps what grew: `node scripts/grow-hotel.mjs`. */
import { writeFile } from 'node:fs/promises';
import { growHotel } from '../src/engine/world/hotel/hotel-growing.ts';

const FILE = new URL('../src/engine/world/hotel/hotel-grown.ts', import.meta.url);
const HEADER = "/** @central The hotel as it grew in this wall of the rift: its cells, the doorways between them and its windows. Written by scripts/grow-hotel.mjs; hotel-plan.ts reads it. */\nimport type { Burrow } from '../burrow/index.ts';";
const parts = Object.entries(growHotel()).map(([part, all]) => `  ${part}: [\n${all.map((one) => `    ${JSON.stringify(one)},\n`).join('')}  ],\n`);
await writeFile(FILE, `${HEADER}\n\nexport const HOTEL_GROWN: Burrow = {\n${parts.join('')}};\n`);
