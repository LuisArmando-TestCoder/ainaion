/** @central Everything the engine draws first asks whether the eye can see it, so that one more element costs nothing where nobody looks. A file that draws and never asks is refused. ASKED_ELSEWHERE holds the files that were there before the rule: whoever calls them asks, or nobody does yet. tests/lint-draws-when-seen.test.ts lets that list only shrink. */
const ASKED_ELSEWHERE = [
  'air-layer', 'bat-pass', 'book-drawer', 'butterfly-pass', 'cave-meadow-pass', 'cave-mouth-pass', 'cave-pass', 'composite-pass', 'creature-pass', 'ember-pass',
  'far-garden-drawer', 'far-woods-painter', 'figure-pass', 'figure-shape', 'finish-pass', 'floating-book-drawer', 'floating-drawer', 'forest-pass', 'forest-shelf',
  'fullscreen', 'gallery-works', 'giant-pass', 'giant-water-pass', 'glider-pass', 'glow-tree-pass', 'hotel-drawer', 'jungle-drawer', 'lamp-light-pass', 'masonry-pass',
  'meteorite-pass', 'molecule-pass', 'mouth-pass', 'passing-shade', 'pit-pass', 'portal-pass', 'renderer', 'rock-pass', 'rock-shade', 'rock-shelf', 'root-flowers',
  'roots-pass', 'sand-pass', 'script-drawer', 'ship-ink', 'ship-interior-pass', 'snowfall-pass', 'stone-shade', 'stream-drawer', 'sun-rays-pass', 'temple-meadow-pass',
  'trace-pass', 'tree-shade-pass', 'view-pipeline', 'wall-window-drawer', 'wendigo-pass', 'white-room-pass', 'white-side-pass', 'wood-pass',
];

const DRAWS = /\.(draw|drawIndexed|drawIndirect|drawIndexedIndirect)\(/;
const ASKS = /\b(inPicture|isInView|inView|visibleFrom|isOverHorizon)\b|\bsees\(/;

const pieceOf = (filename) => /engine\/gpu\/([\w-]+)\.ts$/.exec(filename.replaceAll('\\', '/'))?.[1];

export const isBlind = (written) => DRAWS.test(written) && !ASKS.test(written);

export const drawsWhenSeen = {
  meta: {
    type: 'problem',
    docs: { description: 'Whatever is drawn is first looked for in the picture.' },
    messages: { blind: 'This draws without asking whether anybody sees it. Ask `inPicture` or `isOverHorizon` first, or draw it with createScatteredPass, which asks for you.' },
    schema: [],
  },
  create(context) {
    const piece = pieceOf(context.filename);
    if (piece === undefined || ASKED_ELSEWHERE.includes(piece)) return {};
    return {
      Program(node) {
        if (isBlind(context.sourceCode.getText())) context.report({ node, messageId: 'blind' });
      },
    };
  },
};

export { ASKED_ELSEWHERE };
