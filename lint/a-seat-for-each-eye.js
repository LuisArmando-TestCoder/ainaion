const EYES = new Set(['eye', 'camera', 'lens']);
const isLensMember = (member) => member.type === 'TSPropertySignature' && EYES.has(member.key.name);
const typesIn = (type) => (type?.type === 'TSUnionType' ? type.types : [type]);

export const aSeatForEachEye = {
  meta: {
    type: 'problem',
    docs: { description: 'A picture is drawn for more than one eye, so what is kept for an eye is kept for each of them.' },
    messages: {
      oneSeat: "'{{name}}' keeps the work of one eye only. The mirror and the picture take turns, so it is done anew twice a picture. Keep it with keptForFew from src/engine/math/last-few.ts.",
    },
    schema: [],
  },
  create(context) {
    return {
      VariableDeclarator({ id, parent }) {
        if (parent.kind !== 'let') return;
        const keepsAnEye = typesIn(id.typeAnnotation?.typeAnnotation).some((type) => type?.type === 'TSTypeLiteral' && type.members.some(isLensMember));
        if (keepsAnEye) context.report({ node: id, messageId: 'oneSeat', data: { name: id.name } });
      },
    };
  },
};
