/** @central Opens the finished recording of an old piece as the world does, and measures it. */
import { unpack } from '../src/app/audio/music/old-pieces.ts';
import { RECORDINGS } from '../src/app/audio/music/recordings.ts';
import type { OldPiece } from '../src/engine/music/index.ts';
import type { recordCathedral } from './cathedral-journey.ts';

export async function unpackOldPiece(name: OldPiece): Promise<Awaited<ReturnType<typeof recordCathedral>>> {
  const buffer = await unpack(RECORDINGS[name]);
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const loudness = channels.map((channel) => Math.sqrt(channel.reduce((sum, value) => sum + value * value, 0) / channel.length));
  return { channels, note: { seconds: buffer.duration, loudness } };
}
