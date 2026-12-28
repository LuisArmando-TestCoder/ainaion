/** @central Refuses a pull written by hand. Everything that falls asks engine/gravity, so that a number for gravity stands nowhere else: not under a name, not in a product or a quotient, not in a shader. Only the recipe of a planet says how strongly it pulls. */
const HOMES = [/engine\/gravity\//, /engine\/world\/planets\//];
const NAMED = /gravity/i;
const EARTHLY = /(?<![\d.])9\.8(0|1|07|0665)?(?![\d.])/;

const isNumber = (node) => node?.type === 'Literal' && typeof node.value === 'number';
const isEarthly = (node) => isNumber(node) && EARTHLY.test(node.raw);
const nameOf = (node) => node?.name ?? node?.value;

export const oneGravity = {
  meta: {
    type: 'problem',
    docs: { description: 'Gravity is worked out in one place, from the mass of a world and the distance to its centre.' },
    messages: { own: 'This writes a pull of its own. Where something falls at a place, ask gravityOf(ground, position) or weightAt(mass, distance); for a look on the ground take GRAVITY from engine/gravity/pull.ts.' },
    schema: [],
  },
  create(context) {
    if (HOMES.some((home) => home.test(context.filename.replaceAll('\\', '/')))) return {};
    const refuse = (node) => context.report({ node, messageId: 'own' });
    const refuseNamed = (node, key, value) => {
      if (NAMED.test(nameOf(key)) && isNumber(value)) refuse(node);
    };
    return {
      Property: (node) => refuseNamed(node, node.key, node.value),
      VariableDeclarator: (node) => refuseNamed(node, node.id, node.init),
      AssignmentPattern: (node) => refuseNamed(node, node.left, node.right),
      BinaryExpression: (node) => {
        if (['*', '/'].includes(node.operator) && [node.left, node.right].some(isEarthly)) refuse(node);
      },
      TemplateElement: (node) => {
        if (EARTHLY.test(node.value.raw)) refuse(node);
      },
    };
  },
};
