/** @central Every tree of every world wears its skin from the one system: bark, moss and leaves of engine/mappings/textures/living-tree.wgsl.ts. A shader that paints a tree, by its type in lint/one-element.js or because it has a matter called bark, and does not take that piece and use both its wood and its leaves, is refused, so a tree that is added later has them from its first day. BARE names the few that show no skin: groves that are a few pixels wide, trees that are only lines of light, and water lilies. HEWN names what is built of bark that no longer lives. */
import { elementsOf, pieceOf } from './one-element.js';

const TREES = ['trees', 'lightTrees', 'snowThickets'];
const BARE = ['far-woods', 'glow-tree', 'far-garden'];
const HEWN = ['temple', 'chalet'];
const HAS_BARK = /\(\s*'bark'\s*\)/;
const PAINTS = /@fragment\b/;
const DRESSED = [/livingTreeWgsl\(/, /\b(livingWood|giantBark)\(/, /\bliving(Leaf|Needle|Petal)\(/];

export const dressedTrees = {
  meta: {
    type: 'problem',
    docs: { description: 'Every tree wears the bark, the moss and the leaves of the one system.' },
    messages: { naked: 'This paints a tree without its layered bark, moss and leaves. Take livingTreeWgsl from engine/mappings/textures, lay livingWood on its wood and livingLeaf, livingNeedle or livingPetal on its green.' },
    schema: [],
  },
  create(context) {
    const piece = pieceOf(context.filename);
    if (piece === undefined || [...BARE, ...HEWN].includes(piece)) return {};
    const written = context.sourceCode.getText();
    const isTree = HAS_BARK.test(written) || elementsOf(piece).some((element) => TREES.includes(element));
    return {
      Program(node) {
        if (isTree && PAINTS.test(written) && !DRESSED.every((part) => part.test(written))) context.report({ node, messageId: 'naked' });
      },
    };
  },
};

export { BARE };
