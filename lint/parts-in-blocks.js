/** @central Whatever a building repeats is a block: worked on once around its own middle, laid by its place, and drawn by the graphics card in one go. A turned body, a run, a bunch of flowers, a garland or an angel made inside a loop and outside `blockOf` is refused, because each copy would then become triangles of its own, never plainer from afar. */
const REPEATS = ['map', 'flatMap', 'from', 'forEach'];
const WORKED = ['turned', 'run', 'blossoms', 'garland', 'angel'];

const calledName = ({ callee }) => callee.property?.name ?? callee.name;
const isBlock = (node) => node.type === 'CallExpression' && calledName(node) === 'blockOf';
const isRepeated = (node, parent) => /Function/.test(node.type) && parent?.type === 'CallExpression' && parent.arguments.includes(node) && REPEATS.includes(calledName(parent));

function isLoose(ancestors) {
  const last = ancestors.findLastIndex((node, index) => isBlock(node) || isRepeated(node, ancestors[index - 1]));
  if (last < 0 || isBlock(ancestors[last])) return false;
  return !ancestors.slice(0, last).some(isBlock);
}

export const partsInBlocks = {
  meta: {
    type: 'problem',
    docs: { description: 'What a building repeats is laid as a block.' },
    messages: { loose: 'This part is repeated and is not a block, so every copy is meshed anew and drawn as finely from afar as from close by. Make it once around [0, 0, 0] and lay it with `blockOf(what, at, pieces)`.' },
    schema: [],
  },
  create(context) {
    const refuseLoose = (node) => {
      if (isLoose(context.sourceCode.getAncestors(node))) context.report({ node, messageId: 'loose' });
    };
    return {
      'CallExpression[callee.name="turned"]': refuseLoose,
      ObjectExpression(node) {
        if (node.properties.some(({ key, value }) => key?.name === 'form' && WORKED.includes(value?.value))) refuseLoose(node);
      },
    };
  },
};
