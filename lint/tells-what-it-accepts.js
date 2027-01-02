/** @central Refuses a seat, a bed or a table that does not say what it accepts. Sitting, lying and putting things down read only what a piece of furniture says itself (`accepts`, in engine/mappings/levels), so a chair without it is a chair nobody can sit on. AWAITED names those that stood here before and still owe it; it only becomes shorter. */
const FURNITURE = /(^|[\s-])(chair|armchair|throne|sofa|couch|settle|bench|stool|footstool|seat|bed|cot|hammock|table|desk|nightstand|washstand|counter|workbench)$/;
export const AWAITED = ['chair', 'deck chair'];

const keyOf = (property) => property.key?.name ?? property.key?.value;
const valueOf = (object, name) => object.properties.find((property) => keyOf(property) === name)?.value;

export const tellsWhatItAccepts = {
  meta: {
    type: 'problem',
    docs: { description: 'Every seat, bed and table says what it accepts.' },
    messages: {
      silent: 'A {{name}} nobody can use. Give it `accepts: [takesSitter(...)]`, `[takesSleeper(...)]` or `[takesThings(...)]` from engine/mappings/levels.',
      settled: 'The {{name}} says what it accepts now: take it off AWAITED in lint/tells-what-it-accepts.js.',
    },
    schema: [],
  },
  create: (context) => ({
    ObjectExpression(node) {
      const named = valueOf(node, 'name');
      const name = named?.type === 'Literal' ? String(named.value) : '';
      if (!FURNITURE.test(name) || !valueOf(node, 'solids')) return;
      const isTold = Boolean(valueOf(node, 'accepts'));
      const isAwaited = AWAITED.includes(name);
      if (!isTold && !isAwaited) context.report({ node: named, messageId: 'silent', data: { name } });
      if (isTold && isAwaited) context.report({ node: named, messageId: 'settled', data: { name } });
    },
  }),
};
