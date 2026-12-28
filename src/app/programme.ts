/** @central When an old piece plays. A piece begins once its place has held for a moment, plays to its end, and then rests so that the song of the place is heard again; one that goes round plays for as long as he stays. When he leaves its place it stops, and rests a little too, so nothing starts over and over at a border. */
import { OLD_PIECES, type OldPiece } from '../engine/music/index.ts';

export const PROGRAMME = { settlesSeconds: 3, restsSeconds: 75, returnsAfterSeconds: 20 } as const;

export interface Programme {
  readonly step: (wanted: OldPiece | null, seconds: number) => OldPiece | null;
}

export function createProgramme(): Programme {
  const rests = new Map<OldPiece, number>();
  let playing: { readonly piece: OldPiece; readonly left: number } | null = null;
  let hoped: { readonly piece: OldPiece; readonly held: number } | null = null;

  const rest = (seconds: number): void => {
    for (const [piece, left] of rests) {
      if (left > seconds) rests.set(piece, left - seconds);
      else rests.delete(piece);
    }
  };

  const playOn = (wanted: OldPiece | null, seconds: number): void => {
    if (!playing) return;
    const { piece, left } = playing;
    if (wanted === piece && left > seconds) {
      playing = { piece, left: left - seconds };
      return;
    }
    rests.set(piece, wanted === piece ? PROGRAMME.restsSeconds : PROGRAMME.returnsAfterSeconds);
    playing = null;
  };

  const begin = (wanted: OldPiece | null, seconds: number): void => {
    if (playing) return;
    hoped = wanted && { piece: wanted, held: hoped?.piece === wanted ? hoped.held + seconds : 0 };
    if (!hoped || hoped.held < PROGRAMME.settlesSeconds || rests.has(hoped.piece)) return;
    const { seconds: lasts, goesRound } = OLD_PIECES[hoped.piece];
    playing = { piece: hoped.piece, left: goesRound ? Infinity : lasts };
    hoped = null;
  };

  return {
    step: (wanted, seconds) => {
      rest(seconds);
      playOn(wanted, seconds);
      begin(wanted, seconds);
      return playing?.piece ?? null;
    },
  };
}
