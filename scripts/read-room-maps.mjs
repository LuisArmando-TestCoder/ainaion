/** @central Reads the painted rooms again after a picture has changed, and keeps what they say: `node scripts/read-room-maps.mjs`. A room is two pictures in assets/rooms, and the floor of a house two in assets/houses, `<name>-what.png` and `<name>-holds.png`, one pixel for each square of floor. */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readPng } from './png.mjs';

const PICTURES = ['../assets/houses/', '../assets/rooms/'].map((folder) => new URL(folder, import.meta.url));
export const ROOM_MAPS = new URL('../src/engine/world/hotel/room-pictures.ts', import.meta.url);
const HEADER = "/** @central The pictures of the painted rooms as rows of letters, one letter for each colour. Written by scripts/read-room-maps.mjs from assets/rooms; hotel-painted.ts reads it. */\nimport type { Picture } from '../../mappings/levels/index.ts';\n\nexport const ROOM_PICTURES = {\n";

function lettered(pixels) {
  const colours = [...new Set(pixels.flat())].sort();
  return { colours, rows: pixels.map((row) => row.map((colour) => String.fromCharCode(97 + colours.indexOf(colour))).join('')) };
}

const asText = ({ colours, rows }) => `{\n    colours: [${colours.map((colour) => `'${colour}'`).join(', ')}],\n    rows: [\n${rows.map((row) => `      '${row}',\n`).join('')}    ],\n  }`;

export async function roomMapsWritten() {
  const files = (await Promise.all(PICTURES.map(async (folder) => (await readdir(folder)).filter((file) => file.endsWith('.png')).sort().map((file) => new URL(file, folder))))).flat();
  const parts = await Promise.all(files.map(async (file) => `  '${basename(file.pathname, '.png')}': ${asText(lettered(readPng(await readFile(file))))},\n`));
  return `${HEADER}${parts.join('')}} as const satisfies Readonly<Record<string, Picture>>;\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await writeFile(ROOM_MAPS, await roomMapsWritten());
