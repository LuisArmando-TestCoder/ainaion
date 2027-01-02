/** @central Holds the list of objects at the handover: nothing new owes a skill, and what the list says is worn is really taken from the engine. It is compared with the base, or, while the base has no list yet, with the first commit that brought one: `npm run objects:kept -- [base]`. */
import { globSync, readFileSync } from 'node:fs';
import { listAtBase } from './list-at-base.mjs';
import { emptyClaims, newlyOwed, OBJECTS, SKILLS, wronglyExcused } from './skills-owed.mjs';

const LIST = 'lint/objects.js';
const [base = 'origin/master'] = process.argv.slice(2);
const before = (await listAtBase(LIST, base)) ?? { OBJECTS, SKILLS };

const filesOf = ({ paintedBy, builtIn }, skill) => (skill === 'skin' ? paintedBy.map((piece) => `src/engine/gpu/shaders/${piece}.wgsl.ts`) : builtIn.flatMap((place) => (place.endsWith('/') ? globSync(`src/engine/${place}**/*.ts`) : [`src/engine/${place}`])));
const textsOf = (group, skill) => filesOf(group, skill).map((file) => readFileSync(file, 'utf8'));

const refused = [...newlyOwed(before, { OBJECTS, SKILLS }), ...wronglyExcused(before, { OBJECTS, SKILLS }), ...emptyClaims(OBJECTS, textsOf)];
if (refused.length > 0) {
  console.error(refused.join('\n'));
  process.exit(1);
}
console.log('Nothing new owes a skill, and every skill that is named is worn.');
