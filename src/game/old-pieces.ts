/** @central The old pieces of the world and how long and how loud each one is. They are played from recordings made by the world's own instruments: `npm run press:old-pieces` renders the scores in verify/ again and writes them to assets/old-pieces. `cathedral` is Debussy's La cathédrale engloutie, bars 14 to 41; `gymnopedie` Satie's Gymnopédie No. 1, bars 1 to 39; `footsteps` Debussy's Des pas sur la neige, bars 1 to 7 and 26 to 36; `endaro` the opening of Tyagaraja's Endaro Mahanubhavulu; `chant`, `steppe` and `flute` were made for this world in the Tibetan, the Mongolian and the cedar flute manner. `caves`, `prairie` and `rift` are O's own songs: they have no score here, so `npm run press:song -- <song> <recording>` writes one from the recording O made, and each goes round without an end for as long as he is in its place. */
export interface PressedPiece {
  readonly seconds: number;
  readonly level: number;
  readonly hertz: number;
  readonly kilobits: number;
  readonly goesRound: boolean;
}

const FROM_A_SCORE = { hertz: 24000, kilobits: 56, goesRound: false } as const;
const FROM_A_RECORDING = { hertz: 32000, kilobits: 96, goesRound: true } as const;

export const OLD_PIECES = {
  cathedral: { seconds: 108, level: 0.25, ...FROM_A_SCORE },
  endaro: { seconds: 74, level: 0.18, ...FROM_A_SCORE },
  chant: { seconds: 96, level: 0.14, ...FROM_A_SCORE },
  steppe: { seconds: 98, level: 0.29, ...FROM_A_SCORE },
  flute: { seconds: 50, level: 0.08, ...FROM_A_SCORE },
  gymnopedie: { seconds: 109, level: 0.35, ...FROM_A_SCORE },
  footsteps: { seconds: 107, level: 0.39, ...FROM_A_SCORE },
  caves: { seconds: 180.2, level: 0.18, ...FROM_A_RECORDING },
  prairie: { seconds: 200.7, level: 0.21, ...FROM_A_RECORDING },
  rift: { seconds: 164.4, level: 0.14, ...FROM_A_RECORDING },
} as const satisfies Record<string, PressedPiece>;

export type OldPiece = keyof typeof OLD_PIECES;
export const OWN_SONGS = ['caves', 'prairie', 'rift'] as const satisfies readonly OldPiece[];
export type OwnSong = (typeof OWN_SONGS)[number];
export type ScoredPiece = Exclude<OldPiece, OwnSong>;

export const OLD_PIECE_NAMES = Object.keys(OLD_PIECES) as readonly OldPiece[];
