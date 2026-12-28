import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { press, PRESSED_FOLDER } from './pressing.mjs';
import { recordInBrowser } from './record.mjs';

const PIECES = ['cathedral', 'endaro', 'chant', 'steppe', 'flute', 'gymnopedie', 'footsteps'];
const wanted = process.argv.length > 2 ? process.argv.slice(2) : PIECES;
const scratch = await mkdtemp(join(tmpdir(), 'old-pieces-'));
const recorded = (name) => join(scratch, `${name}.wav`);
await mkdir(PRESSED_FOLDER, { recursive: true });
await recordInBrowser('verify/old-pieces.ts', 'recordOldPiece', wanted.map((name) => ({ output: recorded(name), args: [name] })));
const pressed = wanted.map((name) => press(recorded(name), name));
await rm(scratch, { recursive: true });
console.log(pressed.join('\n'));
