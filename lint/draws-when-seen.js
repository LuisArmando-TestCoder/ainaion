/** @central Everything the engine draws first asks whether the eye can see it, so that one more element costs nothing where nobody looks. A file that draws and never asks is refused. ASKED_ELSEWHERE holds the files that were there before the rule: whoever calls them asks, or nobody does yet. tests/lint-draws-when-seen.test.ts lets that list only shrink. */
const ASKED_ELSEWHERE = [
  'air-layer', 'bat-pass', 'book-drawer', 'cave-mouth-pass', 'composite-pass', 'creature-pass', 'ember-pass', 'figure-pass',
  'figure-shape', 'finish-pass', 'floating-book-drawer', 'forest-pass', 'forest-shelf', 'fullscreen', 'gallery-works', 'giant-pass', 'giant-water-pass', 'glider-pass',
  'glow-tree-pass', 'lamp-light-pass', 'masonry-pass', 'meteorite-pass', 'molecule-pass', 'mouth-pass', 'passing-shade', 'pit-pass', 'portal-pass', 'renderer',
  'rock-pass', 'rock-shade', 'rock-shelf', 'root-flowers', 'sand-pass', 'script-drawer', 'ship-ink', 'ship-interior-pass', 'stone-shade',
  'sun-rays-pass', 'temple-meadow-pass', 'trace-pass', 'tree-shade-pass', 'view-pipeline', 'wendigo-pass', 'white-room-pass', 'white-side-pass', 'wood-pass',
];

const DRAWS = /\.(draw|drawIndexed|drawIndirect|drawIndexedIndirect)\(/;
const ASKS = /\b(inPicture|isInView|inView|visibleFrom|isOverHorizon|sphereTouches|createSodGrass|createScatteredPass|seenIn[A-Z]\w*)\b|\bshownIn\(view\)|\bsees\(/;

const pieceOf = (filename) => /engine\/gpu\/([\w-]+)\.ts$/.exec(filename.replaceAll('\\', '/'))?.[1];

export const isBlind = (written) => DRAWS.test(written) && !ASKS.test(written);

export const drawsWhenSeen = {
  meta: {
    type: 'problem',
    docs: { description: 'Whatever is drawn is first looked for in the picture.' },
    messages: { blind: 'This draws without asking whether anybody sees it. Ask `inPicture`, `sphereTouches` or `isOverHorizon` first, or for rooms a search through the doors named `seenIn…` like `seenInHotel`, or draw it with createScatteredPass or createSodGrass, which ask for you.' },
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
