const LOOKS_AHEAD = /^(gaze|looking|lookingAt|lookDirection|viewDirection|aim)$/;
const SAYS_SEEN = /(seen|faced|inview|inpicture|visible|watched|onscreen)$/i;
const SEEN_TABLE = /_SEEN$/;
const REACHES = /^(reach|radius|spreads|tallest)$/;
const COMPARES = new Set(['<', '>', '<=', '>=']);

const nameOf = (node) => (node?.type === 'Identifier' ? node.name : node?.type === 'MemberExpression' ? nameOf(node.property) : '');

function holds(node, test) {
  if (!node || typeof node !== 'object') return false;
  if (test(node)) return true;
  return Object.entries(node).some(([key, value]) => key !== 'parent' && (Array.isArray(value) ? value.some((each) => holds(each, test)) : value && typeof value.type === 'string' && holds(value, test)));
}

const isDotWithGaze = (node) => node.type === 'CallExpression' && nameOf(node.callee) === 'dot' && node.arguments.some((given) => LOOKS_AHEAD.test(nameOf(given)));
const isLineOfSight = (node) => node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && nameOf(node.callee) === 'clear' && node.arguments.length === 2;
const isTypedReach = (node) => node.type === 'Property' && REACHES.test(nameOf(node.key)) && node.value.type === 'Literal';

export const wholeView = {
  meta: {
    type: 'problem',
    docs: { description: 'What is drawn is decided by the whole picture of every camera, never by the middle of one, by a single line of sight, or by a size typed by hand.' },
    messages: {
      gaze: 'This asks whether the middle of the picture points at something, so it vanishes while its edge still shows. Ask seenBy or seenByAny in engine/world/in-view.ts.',
      ray: 'One line of sight cannot tell whether a whole body is hidden. Ask seenBy or seenByAny in engine/world/in-view.ts.',
      typed: 'A mesh that grows past a typed reach vanishes while it still shows. Measure it with engine/mesh/measured.ts.',
    },
    schema: [],
  },
  create(context) {
    const judgeSeen = (name, body) => {
      if (SAYS_SEEN.test(name) && holds(body, isLineOfSight)) context.report({ node: body, messageId: 'ray' });
    };
    return {
      BinaryExpression(node) {
        if (COMPARES.has(node.operator) && [node.left, node.right].some((side) => holds(side, isDotWithGaze))) context.report({ node, messageId: 'gaze' });
      },
      FunctionDeclaration(node) {
        judgeSeen(nameOf(node.id), node.body);
      },
      Property(node) {
        judgeSeen(nameOf(node.key), node.value);
      },
      VariableDeclarator(node) {
        const name = nameOf(node.id);
        judgeSeen(name, node.init);
        if (SEEN_TABLE.test(name) && holds(node.init, isTypedReach)) context.report({ node, messageId: 'typed' });
      },
    };
  },
};
