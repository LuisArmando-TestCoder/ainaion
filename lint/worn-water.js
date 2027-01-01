/** @central Every water wears its layers. A shader that mirrors, drowns or glitters as water has to take its skin from `wornWaterWgsl` in engine/techniques/worn-water.wgsl.ts; a flat water, or one with ripples of its own, is refused. The file where the looks of water are written is the only one that names them without a skin. */
const LOOKS = /\$\{(STILL_WATER_WGSL|riverWaterWgsl\()/;
const WEARS = /\$\{wornWaterWgsl\(/;

export const wornWater = {
  meta: {
    type: 'problem',
    docs: { description: 'Every water is drawn with the layers of its skin.' },
    messages: { bare: 'This water has no layers. Name a water of WATER_SKINS and take its skin from wornWaterWgsl in engine/techniques/worn-water.wgsl.ts.' },
    schema: [],
  },
  create(context) {
    const written = context.sourceCode.getText();
    return {
      Program(node) {
        if (LOOKS.test(written) && !WEARS.test(written)) context.report({ node, messageId: 'bare' });
      },
    };
  },
};
