import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recordInBrowser } from './record.mjs';
import { BAT_ECHO } from '../src/app/audio/bat-voice.ts';

const [folder = join(tmpdir(), 'bat-squeaks')] = process.argv.slice(2);
const FITTED = { squeak: [2, 14], footfall: [1, 6] };
await mkdir(folder, { recursive: true });
const takes = [['squeak', 24], ['footfall', 24], ['nothing', 24], ['bats', 40]];
const [squeak, footfall, nothing, bats] = await recordInBrowser('verify/bat-squeaks.ts', 'recordBats', takes.map(([heard, seconds]) => ({ output: `${folder}/${heard}.wav`, args: [heard, seconds] })));
const decibels = (level) => 20 * Math.log10(level + 1e-7);
const fallsBySeconds = (levels, [from, to]) => (60 * (to - from)) / (decibels(levels[from]) - decibels(levels[to]));
const [echo, ring] = [fallsBySeconds(squeak, FITTED.squeak), fallsBySeconds(footfall, FITTED.footfall)];
const drops = squeak.slice(1, FITTED.squeak[1]).map((level, second) => decibels(squeak[second]) - decibels(level));
const checks = [
  [`a squeak hangs ${(echo / ring).toFixed(2)} times as long as the ringing of the caves, ${echo.toFixed(1)} s against ${ring.toFixed(1)} s`, Math.abs(echo / ring - BAT_ECHO.outlasts) < 0.5],
  [`it falls away by degrees, at most ${Math.max(...drops.slice(1)).toFixed(1)} dB in a second`, Math.max(...drops.slice(1)) < 5 && Math.min(...drops) > -0.5],
  ['its echo is above the quiet of the caves for ten seconds', squeak[10] > 2 * nothing[10]],
  [`a sky of bats stays below full scale, ${decibels(Math.max(...bats)).toFixed(1)} dB`, Math.max(...bats) < 0.25],
];
console.log('squeak  ', squeak.map((level) => decibels(level).toFixed(0)).join(' '));
console.log('footfall', footfall.map((level) => decibels(level).toFixed(0)).join(' '));
console.log('nothing ', nothing.map((level) => decibels(level).toFixed(0)).join(' '));
console.log('bats    ', bats.map((level) => decibels(level).toFixed(0)).join(' '));
for (const [name, passed] of checks) console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}`);
process.exitCode = checks.every(([, passed]) => passed) ? 0 : 1;
