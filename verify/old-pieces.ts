/** @central Every old piece of the world that has a score, by its name. `recordOldPiece` plays it from its score, as `scripts/press-old-pieces.mjs` records it for the world. Nothing here needs a finished recording, so a new piece can be pressed for the first time. */
import type { ScoredPiece } from '../src/engine/music/index.ts';
import { recordCathedral } from './cathedral-journey.ts';
import { recordOldSong } from './old-songs.ts';
import { recordQuietPiece } from './quiet-journeys.ts';

type Recorded = ReturnType<typeof recordCathedral>;

export function recordOldPiece(name: ScoredPiece): Recorded {
  if (name === 'cathedral') return recordCathedral();
  return name === 'gymnopedie' || name === 'footsteps' ? recordQuietPiece(name) : recordOldSong(name);
}
