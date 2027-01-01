/** @central Holds the list of objects at the handover: nothing new owes a skill, and what the list says is worn is really taken from the engine. It is compared with the base, or, while the base has no list yet, with the first commit that brought one: `npm run objects:kept -- [base]`. */
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { emptyClaims, newlyOwed, OBJECTS, SKILLS, wronglyExcused } from './skills-owed.mjs';

const LIST = 'lint/objects.js';
const [base = 'origin/master'] = process.argv.slice(2);
const git = (...words) => execFileSync('git', words, { encoding: 'utf8', maxBuffer: 2 ** 26 }).trim();

const startsAt = git('merge-base', base, 'HEAD');
const hasList = git('ls-tree', '--name-only', startsAt, '--', LIST) !== '';
const first = hasList ? startsAt : git('log', '--reverse', '--format=%H', '--diff-filter=A', `${startsAt}..HEAD`, '--', LIST).split('\n')[0];
const before = first ? await import(`data:text/javascript,${encodeURIComponent(git('show', `${first}:${LIST}`))}`) : { OBJECTS, SKILLS };

const filesOf = ({ paintedBy, builtIn }, skill) => (skill === 'skin' ? paintedBy.map((piece) => `src/engine/gpu/shaders/${piece}.wgsl.ts`) : builtIn.flatMap((place) => (place.endsWith('/') ? globSync(`src/engine/${place}**/*.ts`) : [`src/engine/${place}`])));
const textsOf = (group, skill) => filesOf(group, skill).map((file) => readFileSync(file, 'utf8'));

const refused = [...newlyOwed(before, { OBJECTS, SKILLS }), ...wronglyExcused(before, { OBJECTS, SKILLS }), ...emptyClaims(OBJECTS, textsOf)];
if (refused.length > 0) {
  console.error(refused.join('\n'));
  process.exit(1);
}
console.log('Nothing new owes a skill, and every skill that is named is worn.');
