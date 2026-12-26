/** @central The old pieces of the world and how long and how loud each one is. They are played from recordings made by the world's own instruments: `npm run press:old-pieces` renders the scores in verify/ again and writes them to assets/old-pieces. `cathedral` is Debussy's La cathédrale engloutie, bars 14 to 41; `endaro` the opening of Tyagaraja's Endaro Mahanubhavulu; `chant`, `steppe` and `flute` were made for this world in the Tibetan, the Mongolian and the cedar flute manner. */
export interface PressedPiece {
  readonly seconds: number;
  readonly level: number;
}

export const OLD_PIECES = {
  cathedral: { seconds: 108, level: 0.25 },
  endaro: { seconds: 74, level: 0.18 },
  chant: { seconds: 96, level: 0.14 },
  steppe: { seconds: 98, level: 0.29 },
  flute: { seconds: 50, level: 0.08 },
} as const satisfies Record<string, PressedPiece>;

export type OldPiece = keyof typeof OLD_PIECES;

export const OLD_PIECE_NAMES = Object.keys(OLD_PIECES) as readonly OldPiece[];
