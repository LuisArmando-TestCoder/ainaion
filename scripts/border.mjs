/** @central The map of the border between engine and game, read from the code as it is now. `npm run border` tells for every group of the game inside src/engine how large it is, how many files of the engine know it and which other groups must cross before it or with it, the nearest to crossing first; then the files of the engine that know the most groups, and the files of the game that nothing in the engine takes, which can move to src/game at any quiet moment. `npm run border -- <group>` names the files that know a group and the word or import that gives each away. `npm run border -- --shrink` strikes from lint/game-in-engine.js what is no longer true; it never adds a line. */
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { engineKnowsNoGame, gameGroupOf } from '../lint/engine-knows-no-game.js';
import { GAME_IN_ENGINE, KNOWS_THE_GAME } from '../lint/game-in-engine.js';

const LIST = 'lint/game-in-engine.js';
const ENGINE = 'src/engine/';
const IMPORTS = /(?:from|import\()\s*'(\.[^']+)'/g;
const isEntry = (file) => /^[^/]+\/index\.ts$/.test(file);

const asked = process.argv[2];
if (asked && asked !== '--shrink' && !GAME_IN_ENGINE[asked]) {
  console.error(`No group is called "${asked}". There are: ${Object.keys(GAME_IN_ENGINE).join(', ')}.`);
  process.exit(1);
}

const sources = globSync(`${ENGINE}**/*.ts`).sort().map((path) => ({ file: path.replaceAll('\\', '/').slice(ENGINE.length), text: readFileSync(path, 'utf8') }));
const config = [{ files: ['**/*.ts'], languageOptions: { parser: tseslint.parser }, plugins: { border: { rules: { knows: engineKnowsNoGame } } }, rules: { 'border/knows': ['error', { known: {} }] } }];
const linter = new Linter();
const takenBy = ({ file, text }) => [...text.matchAll(IMPORTS)].map(([, to]) => posix.join(posix.dirname(file), to));
const MOST_KNOWING = 8;
const knowledgeIn = ({ file, text }) => linter.verify(text, config, { filename: `${ENGINE}${file}` }).flatMap(({ message, messageId }) => (messageId === 'knows' ? [/knows the (.+) of this game \((.+)\)/.exec(message).slice(1)] : []));

function shrink(known) {
  const kept = Object.entries(KNOWS_THE_GAME).map(([file, groups]) => [file, groups.filter((group) => known.get(file)?.some(([name]) => name === group))]).filter(([, groups]) => groups.length > 0);
  const lines = kept.map(([file, groups]) => `  '${file}': [${groups.map((group) => `'${group}'`).join(', ')}],\n`).join('');
  const [data] = readFileSync(LIST, 'utf8').split('export const KNOWS_THE_GAME');
  writeFileSync(LIST, `${data}export const KNOWS_THE_GAME = {\n${lines}};\n`);
  const count = (list) => list.reduce((sum, [, groups]) => sum + groups.length, 0);
  console.log(`${count(Object.entries(KNOWS_THE_GAME)) - count(kept)} struck, ${count(kept)} left.`);
}

function tellGroup(group, known) {
  const knowers = [...known].flatMap(([file, groups]) => groups.filter(([name]) => name === group).map(([, by]) => `${file}  by ${by}`));
  console.log(`${knowers.length} files of the engine know "${group}".\n${knowers.join('\n')}`);
}

function tellMap(known) {
  const ours = sources.map((source) => ({ ...source, group: gameGroupOf(source.file) })).filter(({ group }) => group);
  const groups = Object.keys(GAME_IN_ENGINE).map((group) => {
    const own = ours.filter((source) => source.group === group);
    const needsIt = ours.filter((source) => source.group !== group && !isEntry(source.file) && takenBy(source).some((taken) => gameGroupOf(taken) === group));
    return { group, files: own.length, lines: own.reduce((sum, { text }) => sum + text.split('\n').length - 1, 0), knowers: [...known.values()].filter((found) => found.some(([name]) => name === group)).length, needed: [...new Set(needsIt.map((source) => source.group))] };
  });
  const order = groups.sort((one, other) => one.knowers + one.needed.length - other.knowers - other.needed.length);
  for (const { group, files, lines, knowers, needed } of order) console.log(`${group}: ${files} files, ${lines} lines; known by ${knowers} files of the engine${needed.length > 0 ? `; taken by ${needed.join(', ')}` : ''}`);
  const knowing = [...known].sort(([, one], [, other]) => other.length - one.length).slice(0, MOST_KNOWING);
  console.log(`\nKnow the most: ${knowing.map(([file, found]) => `${file} (${found.length})`).join(', ')}`);
  const taken = new Set(sources.filter(({ file }) => !isEntry(file)).flatMap(takenBy));
  console.log(`\nFree to cross: ${ours.filter(({ file }) => !taken.has(file)).map(({ file }) => file).join(', ')}`);
  console.log(`\n${ours.length} of ${sources.length} files in src/engine belong to the game. ${known.size} others know it.`);
}

const known = new Map(sources.map((source) => [source.file, knowledgeIn(source)]).filter(([, found]) => found.length > 0));
if (asked === '--shrink') shrink(known);
else if (asked) tellGroup(asked, known);
else tellMap(known);
