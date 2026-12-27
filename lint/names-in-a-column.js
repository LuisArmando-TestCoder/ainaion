const nameOf = (entry) => (entry.type === 'ImportSpecifier' ? entry.imported.name : entry.type === 'Property' ? entry.key.name : entry.value);
const isName = (entry) => entry?.type === 'ImportSpecifier' || (entry?.type === 'Property' && entry.shorthand) || (entry?.type === 'Literal' && typeof entry.value === 'string');
const inOrder = (one, other) => (nameOf(one) < nameOf(other) ? -1 : 1);

export const namesInAColumn = {
  meta: {
    type: 'layout',
    docs: { description: 'A list that every change adds to holds one name on each line, in alphabetical order, so two changes made at the same time touch different lines and join by themselves.' },
    messages: { column: 'Write one name on each line, in alphabetical order, so changes made side by side do not collide. `npx eslint --fix` does it.' },
    fixable: 'code',
    schema: [],
  },
  create(context) {
    const { sourceCode } = context;
    const judge = (node, entries) => {
      if (entries.length < 2 || !entries.every(isName)) return;
      const opens = sourceCode.getTokenBefore(entries[0]);
      const closes = sourceCode.getTokenAfter(entries.at(-1), ({ value }) => value !== ',');
      const indent = sourceCode.lines[node.loc.start.line - 1].match(/^\s*/)[0];
      const column = `\n${entries.toSorted(inOrder).map((entry) => `${indent}  ${sourceCode.getText(entry)},\n`).join('')}${indent}`;
      const range = [opens.range[1], closes.range[0]];
      if (sourceCode.text.slice(...range) !== column) context.report({ node, messageId: 'column', fix: (fixer) => fixer.replaceTextRange(range, column) });
    };
    return {
      ImportDeclaration: (node) => judge(node, node.specifiers),
      ObjectExpression: (node) => judge(node, node.properties),
      ArrayExpression: (node) => judge(node, node.elements),
    };
  },
};
