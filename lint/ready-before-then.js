const TAKES_LATER = new Set(['then', 'finally']);
const isFunction = (node) => node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression';
const isMadeInPlace = ({ type, parent }) => type === 'ClassName' || (type === 'Variable' && parent.kind !== 'var');

export const readyBeforeThen = {
  meta: {
    type: 'problem',
    docs: { description: 'Work that ends by itself may end at any moment, so all that its ending touches stands above it.' },
    messages: {
      late: "This work may end before '{{name}}' is made, and then the start stops with a black screen. Make '{{name}}' above the line that begins the work.",
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        if (!TAKES_LATER.has(node.callee.property?.name)) return;
        const begins = context.sourceCode.getScope(node).variableScope;
        const late = node.arguments
          .filter(isFunction)
          .flatMap((ending) => context.sourceCode.getScope(ending).through)
          .filter(({ resolved }) => resolved?.scope.variableScope === begins && resolved.defs.some((made) => isMadeInPlace(made) && made.name.range[0] > node.range[0]));
        late.forEach(({ identifier }) => context.report({ node: identifier, messageId: 'late', data: { name: identifier.name } }));
      },
    };
  },
};
