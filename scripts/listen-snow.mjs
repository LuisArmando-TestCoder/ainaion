import { mkdir } from 'node:fs/promises';
import { recordInBrowser } from './record.mjs';

const [folder = 'snow-chimes', seconds = '30'] = process.argv.slice(2);
const SCENES = { chimes: [1, 0, false], silence: [0, 0, false], risen: [1, 0, false, 1], 'music-and-chimes': [1, 3, true], 'music-alone': [0, 3, true] };
await mkdir(folder, { recursive: true });
const takes = Object.entries(SCENES).map(([scene, args]) => ({ output: `${folder}/${scene}.wav`, args: [Number(seconds), ...args] }));
await recordInBrowser('verify/snow-chimes.ts', 'recordSnow', takes);
console.log(takes.map(({ output }) => output).join('\n'));
