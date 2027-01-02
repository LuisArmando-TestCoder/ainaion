/** @central No picture waits for a mason. Whatever a pass or a drawer does for each picture (`PER_PICTURE`, and every function of the file that those reach) may ask small things of a mesh, but never build one, nor look for room for words on a wall: that is asked for by name through `Raise` (mesh/raised.ts), laid in slices, or done when the pass is made. tests/lint-raised-beside.test.ts lets STILL_BUILDING only shrink. */
export const STILL_BUILDING = ['hotel-drawer'];

const PER_PICTURE = new Set(['draw', 'light', 'grow', 'upload', 'sort', 'stir', 'look', 'follow', 'gather', 'step', 'prepare']);
const BUILDS = /(Mesh|Trim|Work|Works|Giant|Body|Text|Cushions|Chores|OfCell|OfThing|Triangles|Masses|Shell|Work)$|^(finished|packedWork|slicedAlong|slicedBy|shareCorners|standingBall|ballOf|cellOf|grow[A-Z]\w*|refrain[A-Z]\w*|writeOnBareWalls)$/;
const WORKSHOPS = /\/(mesh|clues|writing)\//;
const pieceOf = (filename) => /engine\/gpu\/([\w-]+)\.ts$/.exec(filename.replaceAll('\\', '/'))?.[1];
const isFunction = (node) => ['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration'].includes(node?.type);

function namesIn(node, visitorKeys, found = new Set()) {
  if (node.type === 'Identifier') found.add(node);
  for (const key of visitorKeys[node.type] ?? []) for (const child of [node[key]].flat()) {
    if (child && !(node.type === 'MemberExpression' && key === 'property' && !node.computed) && !(node.type === 'Property' && key === 'key' && !node.computed)) namesIn(child, visitorKeys, found);
  }
  return found;
}

export const raisedBeside = {
  meta: {
    type: 'problem',
    docs: { description: 'A mesh is never built inside a picture.' },
    messages: { built: '`{{name}}` builds a mesh while a picture waits. Ask for it through `Raise` (src/engine/mesh/raised.ts) and draw without it until it is there.' },
    schema: [],
  },
  create(context) {
    const piece = pieceOf(context.filename);
    if (piece === undefined || STILL_BUILDING.includes(piece)) return {};
    const builders = new Set();
    const functions = new Map();
    const begins = [];
    return {
      ImportDeclaration({ source, specifiers, importKind }) {
        if (importKind === 'type' || !WORKSHOPS.test(source.value)) return;
        specifiers.filter(({ importKind: kind, imported }) => kind !== 'type' && BUILDS.test(imported?.name ?? '')).forEach(({ local }) => builders.add(local.name));
      },
      FunctionDeclaration(node) {
        if (node.id) functions.set(node.id.name, node);
      },
      VariableDeclarator({ id, init }) {
        if (id.type === 'Identifier' && (isFunction(init) || init?.type === 'ArrayExpression')) functions.set(id.name, init);
      },
      Property({ key, value }) {
        if (PER_PICTURE.has(key.name) && isFunction(value)) begins.push(value);
      },
      'Program:exit'() {
        const { visitorKeys } = context.sourceCode;
        const reached = new Set(begins);
        for (const each of reached) for (const name of namesIn(each.body ?? each, visitorKeys)) {
          if (builders.has(name.name)) context.report({ node: name, messageId: 'built', data: { name: name.name } });
          else if (functions.has(name.name)) reached.add(functions.get(name.name));
        }
      },
    };
  },
};
