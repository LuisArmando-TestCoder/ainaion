/** @central Refuses a being that takes the light of the open sky wherever it is. Beings walk indoors, so their shaders ask `litWhereItStands` of shaders/body-light.wgsl.ts, which knows each lit room. AWAITED holds the beings that are still to be moved to it: the list only shrinks. */
import { ELEMENTS, pieceOf } from './one-element.js';

const OPEN_SKY = /\b(litSurface|drySurface|surfaceLight)\s*\(/;
const AWAITED = new Set(['creature', 'human', 'wendigo']);

export const litWhereItStands = {
  meta: {
    type: 'problem',
    docs: { description: 'A being is lit by the place it stands in, indoors as well as outdoors.' },
    messages: { sky: 'This being takes the light of the open sky even inside a room. Take BODY_LIGHT_WGSL from shaders/body-light.wgsl.ts, ask litWhereItStands, and give the pass the air of the hall as group 2.' },
    schema: [],
  },
  create(context) {
    const piece = pieceOf(context.filename);
    if (!ELEMENTS.beings.home.includes(piece) || AWAITED.has(piece)) return {};
    return {
      TemplateElement(node) {
        if (OPEN_SKY.test(node.value.raw)) context.report({ node, messageId: 'sky' });
      },
    };
  },
};
