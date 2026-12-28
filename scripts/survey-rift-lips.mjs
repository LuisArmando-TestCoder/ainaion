/** @central Measures the land at both lips of the great rift and writes it down for the builders of the great bridge, after the land has changed: `node scripts/survey-rift-lips.mjs`. */
import { writeFile } from 'node:fs/promises';
import { LIPS, surveyLip } from '../tests/support/rift-lip-survey.ts';

const FILE = new URL('../src/engine/world/roots/rift-lip-heights.ts', import.meta.url);
const HEADER = '/** @central The heights of the land at the lips of the great rift, in tenths of a metre from the rim: one row for every step across, one number for every step inward. Written by scripts/survey-rift-lips.mjs; rift-lip.ts reads it. */';

const lips = LIPS.map((lip) => `  ${lip}: [\n${surveyLip(lip).map((row) => `    '${row.join(' ')}',\n`).join('')}  ],\n`).join('');
await writeFile(FILE, `${HEADER}\nexport const riftLipHeights = {\n${lips}} as const;\n`);
