const TIME = /^(seconds|dt|delta|deltaTime|elapsed)$/;
const BLENDERS = new Set(['mix', 'lerp']);

function calleeName(node) {
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'MemberExpression' && node.property.type === 'Identifier') return node.property.name;
  return '';
}

function isExpCall(node) {
  return node.type === 'CallExpression' && calleeName(node.callee) === 'exp';
}

function usesRawTime(node) {
  if (!node || typeof node !== 'object') return false;
  if (isExpCall(node)) return false;
  if (node.type === 'Identifier') return TIME.test(node.name);
  if (node.type === 'MemberExpression') return usesRawTime(node.object) || (node.property.type === 'Identifier' && TIME.test(node.property.name));
  return Object.entries(node).some(([key, value]) => key !== 'parent' && (Array.isArray(value) ? value.some(usesRawTime) : value && typeof value.type === 'string' && usesRawTime(value)));
}

function factors(node) {
  return node.type === 'BinaryExpression' && node.operator === '*' ? [...factors(node.left), ...factors(node.right)] : [node];
}

function isDifference(node) {
  return node.type === 'BinaryExpression' && node.operator === '-';
}

export const frameRateSmoothing = {
  meta: {
    type: 'problem',
    docs: { description: 'Smoothing toward a target by a factor proportional to the step time changes with frame rate.' },
    messages: {
      blend: 'This blend factor grows with the step time, so the motion changes with frame rate. Use 1 - Math.exp(-rate * seconds), or a second-order filter from engine/anim/second-order.',
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        if (BLENDERS.has(calleeName(node.callee)) && node.arguments.length >= 3 && usesRawTime(node.arguments[2])) context.report({ node: node.arguments[2], messageId: 'blend' });
      },
      AssignmentExpression(node) {
        if (node.operator !== '+=') return;
        const parts = factors(node.right);
        if (parts.length > 1 && parts.some(isDifference) && parts.some((part) => !isDifference(part) && usesRawTime(part))) context.report({ node: node.right, messageId: 'blend' });
      },
    };
  },
};
