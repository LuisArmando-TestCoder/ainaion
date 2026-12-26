import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recordInBrowser } from './record.mjs';

const PIECES = ['cathedral', 'endaro', 'chant', 'steppe', 'flute', 'gymnopedie', 'footsteps'];
const FOLDER = 'assets/old-pieces';
const wanted = process.argv.length > 2 ? process.argv.slice(2) : PIECES;
const scratch = await mkdtemp(join(tmpdir(), 'old-pieces-'));
const recorded = (name) => join(scratch, `${name}.wav`);
await mkdir(FOLDER, { recursive: true });
await recordInBrowser('verify/old-pieces.ts', 'recordOldPiece', wanted.map((name) => ({ output: recorded(name), args: [name] })));
wanted.forEach((name) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', recorded(name), '-map_metadata', '-1', '-ar', '24000', '-c:a', 'libmp3lame', '-compression_level', '0', '-b:a', '56k', join(FOLDER, `${name}.mp3`)]));
await rm(scratch, { recursive: true });
console.log(wanted.map((name) => join(FOLDER, `${name}.mp3`)).join('\n'));
