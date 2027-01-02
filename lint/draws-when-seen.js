/** @central Everything the engine draws first asks whether any camera can see it, so that one more element, or one more layer of one, costs nothing where nobody looks. A GarmentDrawer is handed only the wearers whom garments-pass.ts found in the picture. A file that draws and never asks is refused, and so is a layer that sends many pieces at once without being told which picture it is drawn for. FILLS_THE_PICTURE, CASTS and CALLER_ASKS hold the files that do not ask themselves, each with its reason; ASKED_BEFORE holds the layers whose pieces were chosen earlier for that picture. tests/lint-draws-when-seen.test.ts lets these lists only shrink. */
const FILLS_THE_PICTURE = ['air-layer', 'composite-pass', 'finish-pass', 'fullscreen', 'gallery-works', 'molecule-pass', 'mouth-pass', 'passing-shade', 'renderer', 'sand-pass', 'sun-rays-pass', 'temple-meadow-pass', 'view-pipeline', 'white-room-pass', 'white-side-pass'];
const CASTS = ['rock-shade', 'stone-shade', 'tree-shade-pass'];
const CALLER_ASKS = ['book-drawer', 'figure-shape', 'floating-book-drawer', 'forest-pass', 'forest-shelf', 'masonry-pass', 'meteorite-pass', 'rock-pass', 'rock-shelf', 'root-flowers', 'script-drawer', 'ship-ink', 'wood-pass'];
const ASKED_ELSEWHERE = [...FILLS_THE_PICTURE, ...CASTS, ...CALLER_ASKS];
const ASKED_BEFORE = ['far-woods-painter draw', 'floating-drawer drawHalos', 'great-ship-pass draw', 'lamp-light-pass draw'];

const DRAWS = /\.(draw|drawIndexed|drawIndirect|drawIndexedIndirect)\(/;
const ASKS = /\b(inPicture|isInView|inView|seenBy|seenByAny|seenRuns|seenBalls|sphereTouches|createSodGrass|createScatteredPass|GarmentDrawer|showsIn|seenIn[A-Z]\w*)\b|\bshownIn\(view\)|\bsees\(/;
const ORDERS = /^(draw|drawIndexed|drawIndirect|drawIndexedIndirect)$/;
const ENCODERS = /pass|bundle/i;

const pieceOf = (filename) => /engine\/gpu\/([\w-]+)\.ts$/.exec(filename.replaceAll('\\', '/'))?.[1];

export const isBlind = (written) => DRAWS.test(written) && !ASKS.test(written);

const sendsMany = ({ callee, arguments: [, count] }) =>
  callee.type === 'MemberExpression' && ORDERS.test(callee.property.name) && ENCODERS.test(callee.object.name) && (callee.property.name.endsWith('Indirect') || (count !== undefined && count.value !== 1));

function layerRound(node) {
  for (let at = node.parent; at; at = at.parent) if (at.type === 'ArrowFunctionExpression' && at.parent.type === 'Property') return at;
  return undefined;
}

export const drawsWhenSeen = {
  meta: {
    type: 'problem',
    docs: { description: 'Whatever is drawn is first looked for in the whole picture of the camera it is drawn for.' },
    messages: {
      blind: 'This draws without asking whether any camera sees it. Ask `seenRuns` in engine/gpu/seen-runs.ts for rows, `inPicture` or `seenBy` in engine/world/in-view.ts for one thing, or for rooms a search through the doors named `seenIn…` like `seenInHotel`, or draw it with createScatteredPass or createSodGrass, which ask for you.',
      sightless: 'This layer sends many pieces and is not told which picture it is drawn for, so it cannot leave out what that camera does not show. Take the view beside the pass and draw the runs `seenRuns` gives for it.',
    },
    schema: [],
  },
  create(context) {
    const piece = pieceOf(context.filename);
    if (piece === undefined || ASKED_ELSEWHERE.includes(piece)) return {};
    return {
      Program(node) {
        if (isBlind(context.sourceCode.getText())) context.report({ node, messageId: 'blind' });
      },
      CallExpression(node) {
        if (!sendsMany(node)) return;
        const layer = layerRound(node);
        if (layer?.params.length === 1 && !ASKED_BEFORE.includes(`${piece} ${layer.parent.key.name}`)) context.report({ node, messageId: 'sightless' });
      },
    };
  },
};

export { ASKED_BEFORE, ASKED_ELSEWHERE };
