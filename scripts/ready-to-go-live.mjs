/** @central Refuses to let a page go live until every place has been counted on it and stayed inside its drawing limits. */
import { readFileSync } from 'node:fs';
import { markOf, uncounted } from './drawing-counted.mjs';
import { DRAWING_LIMITS } from './drawing-limits.mjs';

const missing = uncounted(Object.keys(DRAWING_LIMITS), markOf(readFileSync('dist/index.html')));
if (missing.length > 0) throw new Error(`Not ready: run "npm run verify:work -- ${missing.join(' ')}" on this build`);
console.log('ready: every place is inside its drawing limits');
