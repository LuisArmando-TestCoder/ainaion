/** @central Refuses a second reckoning of which bodies there are in space and how they pull together. Where a body stands and what pulls on whoever flies is asked of the one map in engine/world/space, so that flight, hyperdrive, radar and pictures can never disagree. */
const HOMES = [/engine\/gravity\//, /engine\/world\/space\//, /engine\/world\/masses\.ts$/];
const RECKONS = new Set(['pullInFreeFall', 'pullOfAll', 'circledIn', 'asDenseAs']);

export const oneSpace = {
  meta: {
    type: 'problem',
    docs: { description: 'The bodies of space and their pull together are reckoned by one map.' },
    messages: { own: 'This reckons with the bodies of space by itself. Ask the map: starMap.pullAt(place, seconds) or starMap.bodiesAt(seconds), from engine/world/space/star-map.ts. A new body is one more entry there.' },
    schema: [],
  },
  create(context) {
    if (HOMES.some((home) => home.test(context.filename.replaceAll('\\', '/')))) return {};
    return {
      CallExpression: (node) => {
        if (RECKONS.has(node.callee.name)) context.report({ node, messageId: 'own' });
      },
    };
  },
};
