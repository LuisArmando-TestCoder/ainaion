/** @central Keeps the levels of the mappings one flat row of numbers. Inside any `levels` folder a folder is a number and holds files with telling names and no folders, and a file reads only from its own number or a lower one. What a number means is never its name, so nothing has to be renamed when a level comes between, and a child can never name who holds it. */
import { dirname, join } from 'node:path/posix';

const IN_LEVELS = /(?:^|\/)levels\/(.+)$/;
const A_NUMBER = /^\d+$/;

const insideLevels = (path) => IN_LEVELS.exec(path)?.[1].split('/').slice(0, -1);

export const flatLevels = {
  meta: {
    type: 'problem',
    docs: { description: 'Levels are numbered folders in one flat row, and a level reads only from itself and below.' },
    messages: {
      named: 'The folder "{{folder}}" stands among the levels. A level is only a number; put the telling name on the file.',
      nested: 'Level {{level}} holds a folder. Levels lie side by side: put the file into the level itself or the next number.',
      upward: 'Level {{level}} reads from level {{above}}. Only whoever is above names what is beneath, so turn this round: let the higher one take it by its type or id.',
    },
    schema: [],
  },
  create(context) {
    const file = context.filename.replaceAll('\\', '/');
    const [level, ...deeper] = insideLevels(file) ?? [];
    if (level === undefined) return {};
    const reads = (node) => {
      const from = node.source?.value;
      if (typeof from !== 'string' || !from.startsWith('.')) return;
      const [above] = insideLevels(join(dirname(file), from)) ?? [];
      if (A_NUMBER.test(above ?? '') && Number(above) > Number(level)) context.report({ node, messageId: 'upward', data: { level, above } });
    };
    return {
      Program(node) {
        if (!A_NUMBER.test(level)) context.report({ node, messageId: 'named', data: { folder: level } });
        else if (deeper.length > 0) context.report({ node, messageId: 'nested', data: { level } });
      },
      ImportDeclaration: reads,
      ExportNamedDeclaration: reads,
      ExportAllDeclaration: reads,
    };
  },
};
