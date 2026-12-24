import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recordInBrowser } from './record.mjs';

const [output = join(tmpdir(), 'cave-ring.wav')] = process.argv.slice(2);
const [footfalls] = await recordInBrowser('verify/cave-ring.ts', 'recordRing', [{ output, args: [] }]);
const decibels = ({ left }) => 20 * Math.log10(left + 1e-7);
const levels = (place) => footfalls.filter((each) => each.place === place).map(decibels);
const [land, caves, border] = ['land', 'caves', 'border'].map(levels);
const evened = border.slice(2).map((level, index) => (border[index] + border[index + 1] + level) / 3);
const drops = evened.slice(1).map((level, index) => evened[index] - level);
const checks = [
  ['the caves ring and the land does not', Math.min(...caves.slice(1)) > Math.max(...land.slice(1)) + 20],
  ['the ringing dies away into the white rooms', border.at(-1) < caves.at(-1) - 12],
  ['it dies away by degrees, never at once', Math.max(...drops) < 5 && Math.min(...drops) > -1.5],
  ['a little of it stays in the white rooms', border.at(-1) > Math.max(...land.slice(1)) + 6],
];
for (const each of footfalls) console.log(`${each.place.padEnd(6)} ${each.metresPast.toFixed(0).padStart(4)} m ${decibels(each).toFixed(1)} dB`);
for (const [name, passed] of checks) console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}`);
process.exitCode = checks.every(([, passed]) => passed) ? 0 : 1;
