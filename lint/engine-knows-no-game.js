/** @central Holds the border between the engine and the game: a file of src/engine imports nothing from src/app, src/game or src/config, and neither imports nor names what belongs to this one game. What it is measured by stands in lint/game-in-engine.js: a file listed there may know the groups of its line and no others, and a group it no longer knows has to be struck, so the list shrinks by itself. Comments are free to give an example. */
import { GAME_IN_ENGINE, KNOWS_THE_GAME } from './game-in-engine.js';

const wordsIn = (text) => ` ${(text.match(/[A-Z]?[a-z]+|[A-Z]+(?![a-z])/g) ?? []).join(' ').toLowerCase()} `;
const patternOf = (glob) => new RegExp(`^${glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`);

const readGroup = ([group, { names, tables = [], files }]) => ({
  group,
  names: names.map((name) => ` ${name} `),
  tables: new Set(tables),
  takes: files.filter((glob) => !glob.startsWith('!')).map(patternOf),
  leaves: files.filter((glob) => glob.startsWith('!')).map((glob) => patternOf(glob.slice(1))),
});
const GROUPS = Object.entries(GAME_IN_ENGINE).map(readGroup);

export const gameGroupOf = (file) => GROUPS.find(({ takes, leaves }) => takes.some((one) => one.test(file)) && !leaves.some((one) => one.test(file)))?.group;
const readNames = (text) => {
  const words = wordsIn(text);
  return GROUPS.flatMap(({ group, names, tables }) => {
    const by = tables.has(text) ? text : names.find((name) => words.includes(name))?.trim();
    return by ? [{ group, by }] : [];
  });
};
const alreadyRead = new Map();
function groupsNamedIn(text) {
  const known = alreadyRead.get(text) ?? readNames(text);
  alreadyRead.set(text, known);
  return known;
}

const engineFile = (filename) => /(?:^|\/)src\/engine\/(.+\.ts)$/.exec(filename.replaceAll('\\', '/'))?.[1];
const importedFrom = (file, source) => new URL(source, `file:///src/engine/${file}`).pathname;
const isEntry = (file) => /^[^/]+\/index\.ts$/.test(file);

const MESSAGES = {
  outside: 'The engine imports nothing from {{ where }}. What the game wants is handed in as configuration: docs/engine-and-game.md.',
  knows: 'This file of the engine now knows the {{ group }} of this game ({{ by }}). Take what it needs as an argument and let src/game hand it over: docs/engine-and-game.md.',
  freed: 'This file no longer knows the {{ group }}. Strike it from lint/game-in-engine.js: npm run border -- --shrink.',
};

export const engineKnowsNoGame = {
  meta: {
    type: 'problem',
    docs: { description: 'The engine neither imports nor names the game that is made with it.' },
    messages: MESSAGES,
    schema: [{ type: 'object', properties: { known: { type: 'object' } }, additionalProperties: false }],
  },
  create(context) {
    const file = engineFile(context.filename);
    if (!file) return {};
    const isOfTheGame = gameGroupOf(file) !== undefined;
    const isFree = isOfTheGame || isEntry(file);
    const known = (context.options[0]?.known ?? KNOWS_THE_GAME)[file] ?? [];
    const found = new Map();
    const note = (node, heard) => {
      if (!isFree) for (const { group, by } of heard) if (!found.has(group)) found.set(group, { node, by });
    };
    const noteText = (node, text) => note(node, groupsNamedIn(text));
    const take = (node) => {
      const source = node.source?.value;
      if (typeof source !== 'string' || !source.startsWith('.')) return;
      const path = importedFrom(file, source);
      const where = /^\/src\/(app|game|config)\//.exec(path)?.[1];
      if (where) context.report({ node, messageId: 'outside', data: { where: `src/${where}` } });
      const group = gameGroupOf(path.replace('/src/engine/', ''));
      if (group) note(node, [{ group, by: source }]);
    };
    return {
      Program: (node) => noteText(node, file),
      ImportDeclaration: take,
      ExportNamedDeclaration: take,
      ExportAllDeclaration: take,
      ImportExpression: take,
      Identifier: (node) => noteText(node, node.name),
      Literal: (node) => typeof node.value === 'string' && noteText(node, node.value),
      TemplateElement: (node) => noteText(node, node.value.raw),
      'Program:exit': (program) => {
        for (const [group, { node, by }] of found) if (!known.includes(group)) context.report({ node, messageId: 'knows', data: { group, by } });
        for (const group of known) if (!found.has(group)) context.report({ node: program, messageId: 'freed', data: { group } });
      },
    };
  },
};
