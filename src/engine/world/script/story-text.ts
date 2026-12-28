/** @central What fills the walls of the story dome, in the order it is read: the story told while the world loads, the loose texts that lay about the world, and every chapter of the floating book that tells what happened, which are all but the thoughts it opens with. Nothing is written twice here: each text stays in its own file and this one only strings them together, so a new piece of the story comes to the wall by itself. RING_MESSAGES go round the crown in great letters. A title has a line of its own. */
import { BOOK_CHAPTERS, PLACE_CHAPTERS, THOUGHT_CHAPTERS } from './book-text.ts';
import { CLUE_MESSAGES } from './clue-messages.ts';
import { LOADING_STORY } from './loading-lines.ts';

export const STORY_DOME = 'story dome';

export const RING_MESSAGES: readonly string[] = [
  'Nos te attende inter le stellas',
  'Retorna a nos',
  'Le gentilessa ha rumpite plus cordes que le violentia',
  'Expansion sustenibile',
  'Homeodynamica',
];

const THOUGHTS = new Set([...THOUGHT_CHAPTERS, ...PLACE_CHAPTERS]);
const TOLD_CHAPTERS = BOOK_CHAPTERS.filter((chapter) => !THOUGHTS.has(chapter));

export const STORY_PASSAGES: readonly string[] = [
  LOADING_STORY.map((fact) => `${fact}.`).join(' '),
  Object.values(CLUE_MESSAGES).join(' '),
  ...TOLD_CHAPTERS.flatMap(({ title, paragraphs }) => [title, paragraphs.join(' ')]),
];
