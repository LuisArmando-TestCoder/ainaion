/** @central Which file each technique of the planets lives in, and the marks by which a second copy of one is known. A shader or a planet that writes such a mark outside its home is rejected, so both planets keep getting a technique from one place. The homes left in `awaits` still hold a copy of their own and are to be emptied, never added to. */
const TECHNIQUES = {
  mountains: { marks: [/\b(softRanges|erodedRanges)\s*=|\bfunction (softRanges|erodedRanges)\b|fn (softly|eroded)Ranged\(/], homes: ['engine/techniques/mountains.ts'] },
  moss: { marks: [/fn moss(Over|ed|iness|Paint)\(/], homes: ['engine/techniques/moss.wgsl.ts'] },
  leafCuts: { marks: [/fn (leafHalf|isOffLeaf|isBetweenNeedles)\(/], homes: ['engine/gpu/shaders/leaf-outline.wgsl.ts', 'engine/gpu/shaders/sprig.wgsl.ts'] },
  copies: { marks: [/fn (unitOf|faceDirection|tangentBasis)\(/], homes: ['engine/gpu/shaders/scatter-helpers.wgsl.ts'] },
  softShadow: { marks: [/fn (terrainShadow|treeShade)\(/], homes: ['engine/gpu/shaders/terrain-field.wgsl.ts', 'engine/gpu/shaders/tree-shade.wgsl.ts'] },
  throughLight: { marks: [/pow\((max|clamp)\((againstSun|dot\(-(view|toEye), sun\))/], homes: ['engine/techniques/through-light.wgsl.ts'], awaits: ['engine/gpu/shaders/waterfall.wgsl.ts'] },
  mirror: { marks: [/fn (mirrorPlace|mirroredAlong)\(/], homes: ['engine/gpu/shaders/salt-mirror.wgsl.ts'] },
  movingWater: { marks: [/fn (waveSlope|ripplesAt|poolWaves)\(/], homes: ['engine/techniques/water-waves.wgsl.ts'], awaits: ['engine/gpu/shaders/river.wgsl.ts', 'engine/gpu/shaders/waterfall.wgsl.ts'] },
  mist: { marks: [/mix\(henyeyGreenstein\([^;]*0\.25 \/ PI|fn mistOnWater\(/], homes: ['engine/techniques/mist-light.wgsl.ts', 'engine/techniques/golden-mist.wgsl.ts'], awaits: ['engine/gpu/shaders/fall-mist.wgsl.ts'] },
  speedBlur: { marks: [/fn (slidesPast|speedStreaks)\(/], homes: ['engine/techniques/speed-blur.wgsl.ts'] },
  wingVapour: { marks: [/fn (condensed|wetness)\(/], homes: ['engine/techniques/wing-vapour.wgsl.ts'] },
  materials: { marks: [/fn (gleamOf|gleam|glazed|grazingShare)\(/, /facing \* facing \* \(a \* a - 1\.0\)/], homes: ['engine/techniques/materials.wgsl.ts'] },
  film: { marks: [/fn filmic\(/], homes: ['engine/gpu/shaders/finish.wgsl.ts'] },
  glow: { marks: [/fn (bright\(uv|lampsWithin\()/], homes: ['engine/gpu/shaders/finish.wgsl.ts', 'engine/techniques/lit-windows.wgsl.ts'] },
};

const inside = (filename, homes = []) => homes.some((home) => filename.replaceAll('\\', '/').endsWith(home));

export const oneTechnique = {
  meta: {
    type: 'problem',
    docs: { description: 'Every technique of the planets is written once and shared by all of them.' },
    messages: { second: 'This writes the technique "{{name}}" a second time. Take it from {{home}}, and give it a measure there if a planet needs it to look different.' },
    schema: [],
  },
  create(context) {
    const written = context.sourceCode.getText();
    return {
      Program(node) {
        for (const [name, { marks, homes, awaits }] of Object.entries(TECHNIQUES)) {
          if (inside(context.filename, homes) || inside(context.filename, awaits)) continue;
          if (marks.some((mark) => mark.test(written))) context.report({ node, messageId: 'second', data: { name, home: homes.join(' or ') } });
        }
      },
    };
  },
};

export { TECHNIQUES };
