/** @central Keeps the being whole black. O decided it twice: the player's own character wears no skin, cloth or hair, and no light falls on it, whichever body it wears. So its shader may take only what moves the body and what marks it, and may read no texture, paint or light of its own. */
import { pieceOf } from './one-element.js';

const MAY_TAKE = ['techniques/index.ts', 'planet-recipe.ts', 'common.wgsl.ts', 'figure-skin.wgsl.ts', 'own-body.wgsl.ts', 'screen.wgsl.ts', 'void-figure.wgsl.ts'];
const PAINTS = /\btexture(?:Load|Sample\w*)\s*\(|\bin\.(?:color|normal)\b|\balbedo\w*\b|\w*(?:Lit|Light|Surface)\s*\(/;

export const beingStaysBlack = {
  meta: {
    type: 'problem',
    docs: { description: 'The being is whole black, in every light and place.' },
    messages: { paints: 'The being is whole black by O\'s decision: no texture, paint or light goes into its shader. Other people are painted in human.wgsl.ts.' },
    schema: [],
  },
  create(context) {
    if (pieceOf(context.filename) !== 'figure') return {};
    return {
      ImportDeclaration(node) {
        if (!MAY_TAKE.some((source) => node.source.value.endsWith(source))) context.report({ node, messageId: 'paints' });
      },
      TemplateElement(node) {
        if (PAINTS.test(node.value.raw)) context.report({ node, messageId: 'paints' });
      },
    };
  },
};
