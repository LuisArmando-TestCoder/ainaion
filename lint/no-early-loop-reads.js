/** @central Files that import each other in a circle are loaded one before the other, and which comes first can change with any new import far away. Whatever such a file takes from the others is empty while the file itself is being read, so this rule refuses to use it there. Inside a function it is safe, because functions run once everything is loaded. It does not follow calls: a function that is called while the file is read may still ask too early. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const FROM_NEARBY = /^(?:import|export)\s+(?!type\b)([^;'"]*?)\s*from\s*['"](\.[^'"]+)['"]/gm;
const ONLY_TYPES = /^\{(?:\s*type\s+[^,}]+,?)+\s*\}$/;

export const importsIn = (text) => [...text.matchAll(FROM_NEARBY)].filter(([, names]) => !ONLY_TYPES.test(names)).map(([, , path]) => path);

const readImports = (file) => (existsSync(file) ? importsIn(readFileSync(file, 'utf8')).map((path) => resolve(dirname(file), path)) : []);

export function leadsBack(from, to, importsOf) {
  const seen = new Set();
  const open = [from];
  while (open.length > 0) {
    const file = open.pop();
    if (file === to) return true;
    if (seen.has(file)) continue;
    seen.add(file);
    open.push(...importsOf(file));
  }
  return false;
}

const known = new Map();
const knownImports = (file) => {
  if (!known.has(file)) known.set(file, readImports(file));
  return known.get(file);
};

const isInFunction = (scope) => scope !== null && (scope.type === 'function' || isInFunction(scope.upper));

export const noEarlyLoopReads = {
  meta: { type: 'problem', schema: [], messages: { early: '{{ name }} is still empty here whenever this file is loaded before {{ path }}, because the two import each other. Ask for it inside a function.' } },
  create: (context) => ({
    ImportDeclaration(node) {
      const { filename, sourceCode } = context;
      const path = node.source.value;
      if (node.importKind === 'type' || !path.startsWith('.') || !leadsBack(resolve(dirname(filename), path), filename, knownImports)) return;
      sourceCode.getDeclaredVariables(node)
        .flatMap(({ references }) => references)
        .filter((reference) => reference.isValueReference && !isInFunction(reference.from))
        .forEach(({ identifier }) => context.report({ node: identifier, messageId: 'early', data: { name: identifier.name, path } }));
    },
  }),
};
