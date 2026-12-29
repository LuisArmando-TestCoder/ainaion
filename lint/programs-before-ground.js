/** @central Refuses a drawing or computing program that is asked for only when ground arrives. A program compiles beside the running picture and may be used a while later, so one that a pass asks for in its `fill` is used before it has compiled. Programs are made with their pass; `fill` hands over buffers. */
const ASKS = /^(renderPipeline|computePipeline|createSodGrass|createScatteredPass|create\w+Pass)$/;
const isFilling = ({ type, key }) => type === 'Property' && (key.name ?? key.value) === 'fill';

export const programsBeforeGround = {
  meta: {
    type: 'problem',
    docs: { description: 'Every program of a pass is made with the pass, before anything is filled in.' },
    messages: { late: 'This program is asked for while its ground is filled in, so it is used before it has compiled. Make it where the pass is made and let it ask for the ground when it draws, as createSodGrass does with `lawnNow`.' },
    schema: [],
  },
  create(context) {
    return {
      CallExpression: (node) => {
        if (ASKS.test(node.callee.name) && context.sourceCode.getAncestors(node).some(isFilling)) context.report({ node, messageId: 'late' });
      },
    };
  },
};
