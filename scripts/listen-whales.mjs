import { mkdir } from 'node:fs/promises';
import { recordInBrowser } from './record.mjs';

const [folder = 'whale-calls'] = process.argv.slice(2);
const SCENES = { passing: 150, gathered: 120, shouting: 16, oneByOne: 80, breaks: 80 };
await mkdir(folder, { recursive: true });
const takes = Object.entries(SCENES).map(([scene, seconds]) => ({ output: `${folder}/${scene}.wav`, args: [scene, seconds] }));
await recordInBrowser('verify/whale-passage.ts', 'recordWhales', takes);
console.log(takes.map(({ output }) => output).join('\n'));
