/** @central Every being of every world moves by the one rigging engine, engine/mappings/rigging: it shares its turns among its joints, carries its weight over its feet and drops what moves less than a pixel. Whoever folds a limb in engine/life and takes nothing from that door is refused, so a being that is added later moves like a body from its first day. AWAITED holds the beings that are still to be moved over: the list only shrinks. */
const FOLDS = /\b(solveTwoBone|foldLeg)\(/;
const DOOR = /mappings\/rigging\/index\.ts'/;
const AWAITED = ['engine/life/giant/body.ts', 'engine/life/limb-motor.ts', 'engine/life/wendigo-body.ts'];
const FOLDING = ['engine/life/giant/leg.ts'];

export const bodiesAreRigged = {
  meta: {
    type: 'problem',
    docs: { description: 'Every being moves by the one rigging engine.' },
    messages: {
      alone: 'This being folds its limbs by itself. Give it an anatomy in engine/mappings/rigging/anatomies and take its turns, weight and steps from engine/mappings/rigging/index.ts.',
      moved: 'This being moves by the rigging engine now. Strike it from AWAITED in lint/bodies-are-rigged.js.',
    },
    schema: [],
  },
  create(context) {
    const file = context.filename.replaceAll('\\', '/');
    if (!file.includes('engine/life/') || FOLDING.some((home) => file.endsWith(home))) return {};
    const written = context.sourceCode.getText();
    const isAwaited = AWAITED.some((being) => file.endsWith(being));
    const isRigged = DOOR.test(written);
    return {
      Program(node) {
        if (isAwaited && isRigged) context.report({ node, messageId: 'moved' });
        if (!isAwaited && !isRigged && FOLDS.test(written)) context.report({ node, messageId: 'alone' });
      },
    };
  },
};
