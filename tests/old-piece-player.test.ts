/** @central The song steps back only while a recording really sounds. The world may still ask for a piece whose recording has ended, because its clock stops in the menu and falls behind on a slow machine; the ear's clock decides, so the music can never stay silent. A piece that goes round sounds until the world lets it go. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOldPieces, type Recordings } from '../src/app/audio/music/old-pieces.ts';
import { OLD_PIECE_NAMES, OLD_PIECES, type OldPiece } from '../src/engine/music/index.ts';

const context = { currentTime: 0 } as { currentTime: number } & BaseAudioContext;
const duration = OLD_PIECES.flute.seconds;

class Node {
  gain = { setTargetAtTime: (): void => {} };
  connect = (to: unknown): unknown => to;
  disconnect = (): void => {};
  start = (): void => {};
  stop = (): void => {};
}
class Unpacker {
  decodeAudioData = (): Promise<{ duration: number }> => Promise.resolve({ duration });
}
Object.assign(globalThis, { GainNode: Node, AudioBufferSourceNode: Node, OfflineAudioContext: Unpacker });

const recordings = Object.fromEntries(OLD_PIECE_NAMES.map((name) => [name, new Uint8Array(1)])) as unknown as Recordings;
const asked = (piece: OldPiece | null): { piece: OldPiece | null; pieceLevel: number; duet: number } => ({ piece, pieceLevel: 1, duet: 0 });
const unpacked = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

test('the song steps back from the first sound of a recording to its end, though the world still asks for it', async () => {
  context.currentTime = 10;
  const player = createOldPieces(context, new Node() as unknown as AudioNode, recordings);
  player.hear(asked('flute'));
  assert.equal(player.isSounding(), false);
  await unpacked();
  assert.equal(player.isSounding(), true);
  context.currentTime = 10 + duration - 1;
  assert.equal(player.isSounding(), true);
  context.currentTime = 10 + duration;
  player.hear(asked('flute'));
  assert.equal(player.isSounding(), false);
});

test('a piece that goes round sounds on past its end', async () => {
  context.currentTime = 10;
  const player = createOldPieces(context, new Node() as unknown as AudioNode, recordings);
  player.hear(asked('caves'));
  await unpacked();
  context.currentTime = 10 + 5 * OLD_PIECES.caves.seconds;
  assert.equal(player.isSounding(), true);
  player.hear(asked(null));
  assert.equal(player.isSounding(), false);
});

test('the song returns as soon as the world lets a piece go', async () => {
  const player = createOldPieces(context, new Node() as unknown as AudioNode, recordings);
  player.hear(asked('chant'));
  await unpacked();
  player.hear(asked(null));
  assert.equal(player.isSounding(), false);
});
