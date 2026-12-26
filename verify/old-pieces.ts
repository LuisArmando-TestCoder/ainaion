/** @central Every old piece of the world by its name. `recordOldPiece` plays it from its score, as `scripts/press-old-pieces.mjs` records it for the world; `unpackOldPiece` opens the finished recording as the world does. */
import { unpack } from '../src/app/audio/music/old-pieces.ts';
import { RECORDINGS } from '../src/app/audio/music/recordings.ts';
import type { OldPiece } from '../src/engine/music/index.ts';
import { recordCathedral } from './cathedral-journey.ts';
import { recordOldSong } from './old-songs.ts';

type Recorded = ReturnType<typeof recordCathedral>;

export const recordOldPiece = (name: OldPiece): Recorded => (name === 'cathedral' ? recordCathedral() : recordOldSong(name));

export async function unpackOldPiece(name: OldPiece): Promise<Awaited<Recorded>> {
  const buffer = await unpack(RECORDINGS[name]);
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const loudness = channels.map((channel) => Math.sqrt(channel.reduce((sum, value) => sum + value * value, 0) / channel.length));
  return { channels, note: { seconds: buffer.duration, loudness } };
}
