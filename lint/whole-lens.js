/** @central What a view shows is asked of the whole lens and through one door, world/in-view.ts. A pass that takes the sides of a matrix itself, or hands over a lens put together anew, forgets what the lens knows: that it lies under water and only a part of its picture is ever looked at. */
const SIDES = new Set(['sidePlanes', 'aheadPlane']);
const ASKERS = new Set(['seenBy', 'inPicture', 'sidesSeen', 'planesSeen']);

export const wholeLens = {
  meta: {
    type: 'problem',
    docs: { description: 'A pass asks src/engine/world/in-view.ts what a view shows, and hands it the whole lens.' },
    messages: {
      roundTheDoor: "'{{name}}' knows only a matrix and not which part of the picture shows. Ask sidesSeen, planesSeen, inPicture or seenBy of src/engine/world/in-view.ts with the whole view.",
      tornLens: "'{{name}}' is handed a lens put together anew, which has lost its mirror. Hand over the view itself.",
    },
    schema: [],
  },
  create(context) {
    return {
      ImportSpecifier(node) {
        if (SIDES.has(node.imported.name)) context.report({ node, messageId: 'roundTheDoor', data: { name: node.imported.name } });
      },
      CallExpression({ callee, arguments: [lens] }) {
        if (ASKERS.has(callee.name) && (lens?.type === 'ObjectExpression' || lens?.property?.name === 'viewProjection')) context.report({ node: lens, messageId: 'tornLens', data: { name: callee.name } });
      },
    };
  },
};
