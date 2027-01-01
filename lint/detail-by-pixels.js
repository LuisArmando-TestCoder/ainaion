/** @central Fine detail on a surface fades by how wide a pixel is there, never by how many metres away the lens stands. A distance in metres is wrong on every other screen, zoom and size of a thing: the detail ends too soon or shimmers. `stillSeen` in engine/mappings/textures/seen-from-afar.wgsl.ts is that measure, and engine/mappings/textures/material-grammar.wgsl.ts lays the bands. The files listed fade by metres from before; the list only gets shorter. */
const BY_METRES = /let (?:near|nearness|close|fine|detail) = 1\.0 - smoothstep\([^;]*(?:distance\([^;]*frame\.camera|, away\))/;
const STILL_BY_METRES = [
  'cave-mouth.wgsl.ts',
  'chalet.wgsl.ts',
  'forest.wgsl.ts',
  'giant.wgsl.ts',
  'jungle-bark.wgsl.ts',
  'jungle.wgsl.ts',
  'masonry.wgsl.ts',
  'mountain-works.wgsl.ts',
  'rock.wgsl.ts',
  'rowboat.wgsl.ts',
  'salt-ground.wgsl.ts',
  'stone-relief.wgsl.ts',
  'temple.wgsl.ts',
  'timber.wgsl.ts',
  'wood-plants.wgsl.ts',
];

const isListed = (filename) => STILL_BY_METRES.some((file) => filename.replaceAll('\\', '/').endsWith(`/shaders/${file}`));

export const detailByPixels = {
  meta: {
    type: 'problem',
    docs: { description: 'Surface detail fades by the width of a pixel.' },
    messages: {
      metres: 'This detail fades by metres from the lens. Multiply it by stillSeen(its true size, the width of a pixel), or lay it as a band of a material grammar.',
      done: 'This file no longer fades detail by metres. Strike it from STILL_BY_METRES in lint/detail-by-pixels.js.',
    },
    schema: [],
  },
  create(context) {
    const fades = BY_METRES.test(context.sourceCode.getText());
    const listed = isListed(context.filename);
    return {
      Program(node) {
        if (fades && !listed) context.report({ node, messageId: 'metres' });
        if (!fades && listed) context.report({ node, messageId: 'done' });
      },
    };
  },
};
