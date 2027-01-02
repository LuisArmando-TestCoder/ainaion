/** @central Refuses a picture that asks a carried thing for its place by itself. The book, the glider and the hoverboard stand where the body that is drawn carries them, and only src/app/worn-things.ts works that out. A row or a shade taken from elsewhere is one step old or one step early, and the thing leaves its carrier at speed. */
const HOME = /src\/app\/worn-things\.ts$/;
const CARRIED = new Set(['book', 'gliding', 'boarding']);
const PLACES = new Set(['pack', 'rods']);

const nameOf = (node) => (node?.type === 'MemberExpression' ? node.property?.name : node?.name);

export const onItsCarrier = {
  meta: {
    type: 'problem',
    docs: { description: 'A carried thing is drawn from its carrier, in one place.' },
    messages: { loose: 'This draws a carried thing without its carrier, so it leaves the body at speed and when time goes back. Take it from thingsBetween or thingsNow in src/app/worn-things.ts.' },
    schema: [],
  },
  create(context) {
    if (HOME.test(context.filename.replaceAll('\\', '/'))) return {};
    return {
      CallExpression(node) {
        if (node.callee.type === 'MemberExpression' && PLACES.has(nameOf(node.callee)) && CARRIED.has(nameOf(node.callee.object))) context.report({ node, messageId: 'loose' });
      },
    };
  },
};
