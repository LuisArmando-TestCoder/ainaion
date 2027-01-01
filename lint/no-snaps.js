/** @central The being goes from one place to the next through every place between. Only a portal, and an arrival nobody sees the way of, may set it down elsewhere at once. A floor that moves is no exception: the ground tells the physics through `floorMoves`, and the physics takes along whoever stands on it. MAY_SET_DOWN names the few functions that do; anything else that calls `teleport`, `carry` or `embody` on the simulation is refused. */
export const MAY_SET_DOWN = ['travel', 'standAt', 'perchAt', 'meet', 'liftBy'];

const SETS_DOWN = ['teleport', 'carry', 'embody'];

export const noSnaps = {
  meta: {
    type: 'problem',
    docs: { description: 'Only portals and arrivals move the being at once.' },
    messages: { snaps: 'This sets the being down elsewhere at once. Give its ground a way that leads there and let it walk, slide or fall; only portals and arrivals may skip the way.' },
    schema: [],
  },
  create(context) {
    const isAllowed = (node) => context.sourceCode.getAncestors(node).some((parent) => MAY_SET_DOWN.includes(parent.id?.name));
    return {
      CallExpression(node) {
        const { object, property } = node.callee;
        const isBeing = object?.name === 'simulation' || object?.property?.name === 'simulation';
        if (isBeing && SETS_DOWN.includes(property.name) && !isAllowed(node)) context.report({ node, messageId: 'snaps' });
      },
    };
  },
};
