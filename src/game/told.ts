/** @central What this game tells the music, and what it hears back: the engine's own shapes with the songs and the old pieces of this game filled in. `QUIET` is a moment of which nothing is told, in the white room where everybody begins. */
import { type Conducted as ConductedOf, type Listening as ListeningOf, NOTHING_TOLD, type PartHeard as PartHeardOf, type TimedNote as TimedNoteOf, type Told as ToldOf } from '../engine/music/index.ts';
import type { OldPiece } from './old-pieces.ts';
import type { SongName } from './songs.ts';

export type Told = ToldOf<SongName, OldPiece>;
export type Listening = ListeningOf<SongName, OldPiece>;
export type TimedNote = TimedNoteOf<SongName>;
export type PartHeard = PartHeardOf<SongName>;
export type Conducted = ConductedOf<SongName>;

export const QUIET: Listening = { ...NOTHING_TOLD, song: 'white-room' };
