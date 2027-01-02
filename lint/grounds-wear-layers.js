/** @central Refuses ground painted in one flat colour. A shader that takes the colour of a ground or of a meadow lays it through the layers of GROUNDS (engine/gpu/shaders/grounds.ts), or the eye meets bare paint wherever no blade stands. `NO_GROUND` names the files that take such a colour and draw no ground near the lens: where the colours are made, blades, rocks dusted with sand, and land that is only ever a far backdrop. */
const TAKES = /\b(?:GROUND_COLOURS|groundColour\(|meadowColor\(|meadowGrown\(|turfColor\()/;
const WEARS = /\b(?:earthAt|duneAt|thatched|sodded|turfGround)\(/;
const NO_GROUND = ['biome.wgsl.ts', 'grass.wgsl.ts', 'rock.wgsl.ts', 'bare-land.wgsl.ts'];

const shaderOf = (filename) => /\/gpu\/shaders\/([^/]+\.wgsl\.ts)$/.exec(filename.replaceAll('\\', '/'))?.[1];

export const groundsWearLayers = {
  meta: {
    type: 'problem',
    docs: { description: 'Every ground is laid in layers, on every planet.' },
    messages: { flat: 'This paints ground in a flat colour. Lay it with earthAt or duneAt (ground-layers.wgsl.ts), with sodded or turfGround where grass grows on something else, and name a new kind of ground in GROUNDS (engine/gpu/shaders/grounds.ts).' },
    schema: [],
  },
  create(context) {
    const shader = shaderOf(context.filename);
    if (!shader || NO_GROUND.includes(shader)) return {};
    const text = context.sourceCode.getText();
    return {
      Program(node) {
        if (TAKES.test(text) && !WEARS.test(text)) context.report({ node, messageId: 'flat' });
      },
    };
  },
};
