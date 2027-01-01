/** @central A number that names something, such as the part of a flower or the kind of a stone, goes from the corners to the picture flat. Blended between three equal corners it comes back a hair beside itself, so `==` is true in one pixel and false in the next, and the surface is strewn with specks. */
const CARRIED = /struct \w+ \{[^}]*@builtin\(position\)[^}]*\}/g;
const BLENDED = /@location\(\d+\) (\w+): (?:f32|vec[234]f)/g;
const FLAT = /@interpolate\(flat\) (\w+):/g;
const NAMED = /\bin\.(\w+)(?:\.[xyzw])? (?:==|!=) /g;

const namesOf = (text, pattern) => new Set([...text.matchAll(pattern)].map(([, name]) => name));

export const wholeNumbersStayWhole = {
  meta: {
    type: 'problem',
    docs: { description: 'What a shader compares with == is never blended between corners.' },
    messages: { blended: '`in.{{name}}` is blended between the corners and then compared as a whole number, which strews specks. Give it @interpolate(flat).' },
    schema: [],
  },
  create(context) {
    if (!context.filename.endsWith('.wgsl.ts')) return {};
    return {
      Program(node) {
        const text = context.sourceCode.getText();
        const carried = (text.match(CARRIED) ?? []).join('\n');
        const [blended, flat] = [namesOf(carried, BLENDED), namesOf(carried, FLAT)];
        for (const name of namesOf(text, NAMED)) if (blended.has(name) && !flat.has(name)) context.report({ node, messageId: 'blended', data: { name } });
      },
    };
  },
};
