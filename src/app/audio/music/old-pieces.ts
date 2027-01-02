/** @central Plays the old pieces from their recordings. A recording is unpacked only when its piece begins and let go when it ends, at the rate it was pressed in, so it costs little memory and next to nothing while it sounds. One that goes round never ends by itself. `isSounding` goes by the clock of the recording itself, because the world's own clock stops in the menu and falls behind on a slow machine; the song steps back only while it is true. */
import { OLD_PIECES, type OldPiece } from '../../../game/old-pieces.ts';
import type { Told } from '../../../game/told.ts';

export const PRESSED = { followSeconds: 0.4, fadesSeconds: 1.2, letsGoSeconds: 7 } as const;

export type Recordings = Readonly<Record<OldPiece, Uint8Array<ArrayBuffer>>>;

export interface OldPiecePlayer {
  readonly hear: (listening: Pick<Told, 'piece' | 'pieceLevel' | 'duet'>) => void;
  readonly isSounding: () => boolean;
}

interface Turning {
  readonly piece: OldPiece;
  readonly level: GainNode;
  source: AudioBufferSourceNode | null;
  endsAt: number;
  isOver: boolean;
}

export const unpack = (packed: Uint8Array<ArrayBuffer>, hertz: number): Promise<AudioBuffer> => new OfflineAudioContext(2, 1, hertz).decodeAudioData(packed.slice().buffer);

export function createOldPieces(context: BaseAudioContext, into: AudioNode, recordings: Recordings): OldPiecePlayer {
  let turning: Turning | null = null;

  const begin = (piece: OldPiece): Turning => {
    const { hertz, goesRound } = OLD_PIECES[piece];
    const level = new GainNode(context, { gain: 0 });
    const made: Turning = { piece, level, source: null, endsAt: 0, isOver: false };
    void unpack(recordings[piece], hertz).then((buffer) => {
      if (made.isOver) return;
      made.source = new AudioBufferSourceNode(context, { buffer, loop: goesRound });
      made.source.connect(level).connect(into);
      made.source.onended = () => level.disconnect();
      made.source.start();
      made.endsAt = goesRound ? Infinity : context.currentTime + buffer.duration;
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
    isSounding: () => turning !== null && context.currentTime < turning.endsAt,
  };
}
