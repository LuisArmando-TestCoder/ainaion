/** @central Every limb of every tree is a limb of layered geometry (engine/mappings/geometry), so its relief goes level by level as the eye goes away. Most brushes only take a form and cannot do otherwise. Two ways to a plain round pipe of bark are left, the tube of the woods, which is for stalks and twigs, and a loft that says it is bark, and both are refused here, so a tree that is added later has its shape from its first day. THIN names the builders whose wood is no thicker than a finger. */
const THIN = ['plants', 'bushes'];
const BUILDERS = /engine[\\/](mesh|world)[\\/](?:.*[\\/])?([^\\/]+)\.ts$/;

const isCalled = (node, name) => node?.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === name;
const saysBark = (node) => node?.type === 'ObjectExpression' && node.properties.some(({ key, value }) => key?.name === 'matter' && value?.value === 'bark');

export const shapedTrees = {
  meta: {
    type: 'problem',
    docs: { description: 'Every limb of a tree wears a layered form.' },
    messages: {
      pipe: 'This is a tree of plain pipes. Lay the limb with `parts.limb(line, form, paint)`, with a form of engine/mappings/geometry/forms/wood.ts.',
      loft: 'This bark is a plain loft. Build it with `limbLoft` in engine/world/limb-loft.ts, with a form of engine/mappings/geometry/forms/wood.ts.',
    },
    schema: [],
  },
  create(context) {
    const builder = BUILDERS.exec(context.filename)?.[2];
    if (builder === undefined || THIN.includes(builder)) return {};
    return {
      'CallExpression[callee.object.name="parts"][callee.property.name="tube"]': (node) => context.report({ node, messageId: 'pipe' }),
      'CallExpression[callee.name="gardenPart"]': (node) => {
        const [shape, , look] = node.arguments;
        if (saysBark(look) && !isCalled(shape, 'limbLoft')) context.report({ node, messageId: 'loft' });
      },
    };
  },
};
