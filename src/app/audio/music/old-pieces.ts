/** @central Plays the old pieces from their recordings. A recording is unpacked only when its piece begins and let go when it ends, at the rate it was pressed in, so it costs little memory and next to nothing while it sounds. */
import { OLD_PIECES, type Listening, type OldPiece } from '../../../engine/music/index.ts';

export const PRESSED = { hertz: 24000, followSeconds: 0.4, fadesSeconds: 1.2, letsGoSeconds: 7 } as const;

export type Recordings = Readonly<Record<OldPiece, Uint8Array<ArrayBuffer>>>;

export interface OldPiecePlayer {
  readonly hear: (listening: Pick<Listening, 'piece' | 'pieceLevel' | 'duet'>) => void;
}

interface Turning {
  readonly piece: OldPiece;
  readonly level: GainNode;
  source: AudioBufferSourceNode | null;
  isOver: boolean;
}

export const unpack = (packed: Uint8Array<ArrayBuffer>): Promise<AudioBuffer> => new OfflineAudioContext(2, 1, PRESSED.hertz).decodeAudioData(packed.slice().buffer);

export function createOldPieces(context: BaseAudioContext, into: AudioNode, recordings: Recordings): OldPiecePlayer {
  let turning: Turning | null = null;

  const begin = (piece: OldPiece): Turning => {
    const level = new GainNode(context, { gain: 0 });
    const made: Turning = { piece, level, source: null, isOver: false };
    void unpack(recordings[piece]).then((buffer) => {
      if (made.isOver) return;
      made.source = new AudioBufferSourceNode(context, { buffer });
      made.source.connect(level).connect(into);
      made.source.onended = () => level.disconnect();
      made.source.start();
    });
    return made;
  };

  const end = (ending: Turning): void => {
    ending.isOver = true;
    ending.level.gain.setTargetAtTime(0, context.currentTime, PRESSED.fadesSeconds);
    ending.source?.stop(context.currentTime + PRESSED.letsGoSeconds);
  };

  return {
    hear: ({ piece, pieceLevel, duet }) => {
      if (turning && turning.piece !== piece) {
        end(turning);
        turning = null;
      }
      if (!piece) return;
      turning ??= begin(piece);
      turning.level.gain.setTargetAtTime(OLD_PIECES[piece].level * pieceLevel * (1 - duet), context.currentTime, PRESSED.followSeconds);
    },
  };
}
