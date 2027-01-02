/** @central A square in a shader is the thing times itself. `pow` of a number below zero is not a number at all, whatever the power, and one such pixel spreads through everything that is mixed or blurred with it. So `pow(x, 2.0)` is allowed only where x shows that it cannot be negative, as the width of a pixel does. */
const SQUARED = 'pow(';
const KEPT_ABOVE = /^(?:(?:1\.0 - )?(?:max|clamp|smoothstep|abs|length|saturate)\(|(?:\w+\.)?pixel \/ )/;
const SIGNS = { '(': 1, ')': -1 };

function argumentsOf(text, from) {
  let [deep, comma] = [0, -1];
  for (let at = from; at < text.length; at++) {
    deep += SIGNS[text[at]] ?? 0;
    if (deep < 0) return comma < 0 ? null : { base: text.slice(from, comma).trim(), power: text.slice(comma + 1, at).trim() };
    if (text[at] === ',' && deep === 0) comma = at;
  }
  return null;
}

export const squaresAreProducts = {
  meta: {
    type: 'problem',
    docs: { description: 'A shader squares by multiplying.' },
    messages: { squared: '`pow({{base}}, 2.0)` is not a number where its base falls below zero. Name the base and multiply it by itself.' },
    schema: [],
  },
  create(context) {
    if (!context.filename.endsWith('.wgsl.ts')) return {};
    return {
      Program(node) {
        const text = context.sourceCode.getText();
        for (let at = text.indexOf(SQUARED); at >= 0; at = text.indexOf(SQUARED, at + 1)) {
          const found = argumentsOf(text, at + SQUARED.length);
          if (found?.power === '2.0' && !KEPT_ABOVE.test(found.base)) context.report({ node, loc: context.sourceCode.getLocFromIndex(at), messageId: 'squared', data: { base: found.base } });
        }
      },
    };
  },
};
