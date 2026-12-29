/** @central Refuses palms and tree ferns, which no world has any more. A tree fern of the jungle was called only `fern`, so among the plants of the roots that name is refused too wherever it grows or sows a body; the low ferns of the woods and the fern fronds on a trunk are no palms and stay. */
const PLANTS = /engine\/(mesh|world)\//;
const ROOTS = /engine\/(mesh|world)\/roots\//;
const PALM = /^(\w+_)?(palms?|palm_?trees?|tree_?ferns?|golden_?canes?)(_\w+)?$/i;
const FERN = /^fern$/i;
const BODIES = new Set(['ObjectExpression', 'ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration']);

const nameOf = (node) => node?.name ?? node?.value;

export const noPalms = {
  meta: {
    type: 'problem',
    docs: { description: 'No palm and no tree fern grows in any world.' },
    messages: { palm: 'O wants no palms and no tree ferns in any world. Sow another plant of this land in its place.' },
    schema: [],
  },
  create(context) {
    const file = context.filename.replaceAll('\\', '/');
    if (!PLANTS.test(file)) return {};
    const isPalm = (name, body) => PALM.test(name) || (ROOTS.test(file) && FERN.test(name) && BODIES.has(body?.type));
    const refuse = (node, name, body) => {
      if (isPalm(nameOf(name), body)) context.report({ node, messageId: 'palm' });
    };
    return {
      Property: (node) => refuse(node, node.key, node.value),
      VariableDeclarator: (node) => refuse(node, node.id, node.init),
      FunctionDeclaration: (node) => refuse(node, node.id, node),
    };
  },
};
