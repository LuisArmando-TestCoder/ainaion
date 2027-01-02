/** @central Holds the border between engine and game at the handover: the lists of lint/game-in-engine.js may only shrink. They are compared with the base: `npm run border:kept -- [base]`. */
import { GAME_IN_ENGINE, KNOWS_THE_GAME } from '../lint/game-in-engine.js';
import { borderGrown } from './border-grown.mjs';
import { listAtBase } from './list-at-base.mjs';

const [base = 'origin/master'] = process.argv.slice(2);
const now = { GAME_IN_ENGINE, KNOWS_THE_GAME };
const refused = borderGrown((await listAtBase('lint/game-in-engine.js', base)) ?? now, now);
if (refused.length > 0) {
  console.error(refused.join('\n'));
  process.exit(1);
}
console.log('The engine knows no more of the game than before.');
