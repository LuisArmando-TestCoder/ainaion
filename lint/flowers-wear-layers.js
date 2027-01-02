/** @central Every flower of every world wears the same layers: petals, leaves, stems and hearts take their veins, cells and florets from engine/gpu/shaders/flower-body.wgsl.ts, so a new flower cannot be painted flat. Any shader that speaks of petals, blossoms or a lotus is asked. Blossoms on trees take `livingPetal` from mappings/textures/living-leaf.wgsl.ts, which wears the same petal. HOME also holds the outline of a petal, which has no paint. PICTURED names the files where the flower is a painting on something else, such as silk or glass. */
const FLOWER = /\b(?:petals?|blossoms?|lotus)\b/i;
const WEARS = /\b(?:FLOWER_SKIN_WGSL|FLOWER_SKIN_BESIDE_WOOD_WGSL|FLOWER_SHAPE_WGSL|PETAL_TISSUE|livingPetal)\b/;
const HOME = ['flower-body.wgsl.ts', 'leaf-outline.wgsl.ts'];
const PICTURED = ['far-temple.wgsl.ts', 'glider.wgsl.ts', 'hotel.wgsl.ts', 'part-bake.wgsl.ts', 'sanctuary-frame.wgsl.ts', 'stained-glass.wgsl.ts', 'storm-debris.wgsl.ts', 'temple.wgsl.ts'];

const withoutComments = (sourceCode) => sourceCode.getAllComments().reduce((text, { range: [from, to] }) => text.slice(0, from) + ' '.repeat(to - from) + text.slice(to), sourceCode.getText());

export const flowersWearLayers = {
  meta: {
    type: 'problem',
    docs: { description: 'Every drawn flower wears the shared layers of petal, leaf, stem and heart.' },
    messages: {
      plain: 'This draws a flower without its layers. Take FLOWER_SKIN_WGSL from flower-body.wgsl.ts, tell flowerSheet or sheetAlong where the spot lies on its petal, and multiply the paint by the tone of flowerGrown; on a tree, take livingPetal.',
    },
    schema: [],
  },
  create(context) {
    const file = context.filename.replaceAll('\\', '/').split('/').at(-1);
    if (!file.endsWith('.wgsl.ts') || HOME.includes(file) || PICTURED.includes(file)) return {};
    return {
      Program(node) {
        const code = withoutComments(context.sourceCode);
        if (FLOWER.test(code) && !WEARS.test(code)) context.report({ node, messageId: 'plain' });
      },
    };
  },
};
