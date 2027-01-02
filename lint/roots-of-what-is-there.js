/** @central A power or a root of a number below nothing is no number at all, and water mirrors such a point as a black block. `1.0 - x` falls a hair below nothing wherever rounding carries `x` past one, and one card does that where another does not, so it is held at nothing first. */
const LEFT_OVER = /\b(pow|sqrt)\(1\.0 - ([a-z][\w.]*)(?=[,)])/g;

export const rootsOfWhatIsThere = {
  meta: {
    type: 'problem',
    docs: { description: 'What is left of one is held at nothing before a power or a root is taken of it.' },
    messages: { below: '`{{call}}(1.0 - {{name}}` is no number once rounding carries `{{name}}` past one. Write `max(1.0 - {{name}}, 0.0)`.' },
    schema: [],
  },
  create(context) {
    return {
      TemplateElement(node) {
        for (const [, call, name] of node.value.raw.matchAll(LEFT_OVER)) context.report({ node, messageId: 'below', data: { call, name } });
      },
    };
  },
};
