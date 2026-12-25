/** @central Keeps the word that a built page stays inside its drawing limits. Each place that passes `verify:work` leaves a note naming the page it was counted on, and a page may only go live once every place has a note about that very page. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const NOTES = 'dist/drawing-counted';
const noteOf = (place) => `${NOTES}/${place}`;

export const markOf = (page) => createHash('sha256').update(page).digest('hex');

export function noteCount(place, mark, isInside) {
  mkdirSync(NOTES, { recursive: true });
  if (isInside) writeFileSync(noteOf(place), mark);
  else rmSync(noteOf(place), { force: true });
}

export const uncounted = (places, mark, read = (place) => (existsSync(noteOf(place)) ? readFileSync(noteOf(place), 'utf8') : '')) => places.filter((place) => read(place) !== mark);
