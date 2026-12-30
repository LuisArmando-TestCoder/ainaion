/** @central What is written aboard an airship, in letters anybody can read. A letter is a few straight strokes laid as rods, so words need no picture of an alphabet, fade in the mist and stand in every light as the rest of the ship does. A `fingerPost` carries one board for each way, and the board points to where it leads. SIGN_LOOK holds the sizes. */
import type { Piece, Place } from './airship-pieces.ts';
import { blockOf } from './airship-pieces.ts';

export const SIGN_LOOK = { letter: 0.42, slender: 0.6, apart: 0.24, thick: 0.034, board: { pad: 0.24, thick: 0.07, tip: 0.55, proud: 0.012 }, post: { radius: 0.12, first: 2.6, apart: 1.08, tall: 0.4 } } as const;

type Stroke = readonly (readonly [number, number])[];

const LETTERS: Readonly<Record<string, readonly Stroke[]>> = {
  A: [[[0, 0], [0.5, 1], [1, 0]], [[0.2, 0.38], [0.8, 0.38]]],
  B: [[[0, 0], [0, 1], [0.7, 1], [0.95, 0.77], [0.7, 0.53], [0, 0.53]], [[0.7, 0.53], [1, 0.27], [0.7, 0], [0, 0]]],
  C: [[[1, 0.82], [0.72, 1], [0.28, 1], [0, 0.72], [0, 0.28], [0.28, 0], [0.72, 0], [1, 0.18]]],
  D: [[[0, 0], [0, 1], [0.6, 1], [1, 0.7], [1, 0.3], [0.6, 0], [0, 0]]],
  E: [[[1, 1], [0, 1], [0, 0], [1, 0]], [[0, 0.52], [0.75, 0.52]]],
  G: [[[1, 0.82], [0.72, 1], [0.28, 1], [0, 0.72], [0, 0.28], [0.28, 0], [0.72, 0], [1, 0.2], [1, 0.46], [0.58, 0.46]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.52], [1, 0.52]]],
  I: [[[0.5, 0], [0.5, 1]]],
  L: [[[0, 1], [0, 0], [0.95, 0]]],
  M: [[[0, 0], [0, 1], [0.5, 0.35], [1, 1], [1, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  O: [[[0.28, 0], [0, 0.28], [0, 0.72], [0.28, 1], [0.72, 1], [1, 0.72], [1, 0.28], [0.72, 0], [0.28, 0]]],
  P: [[[0, 0], [0, 1], [0.7, 1], [1, 0.75], [0.7, 0.48], [0, 0.48]]],
  R: [[[0, 0], [0, 1], [0.7, 1], [1, 0.75], [0.7, 0.48], [0, 0.48]], [[0.55, 0.48], [1, 0]]],
  S: [[[1, 0.84], [0.72, 1], [0.28, 1], [0, 0.8], [0.2, 0.56], [0.8, 0.44], [1, 0.2], [0.72, 0], [0.28, 0], [0, 0.16]]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  U: [[[0, 1], [0, 0.28], [0.28, 0], [0.72, 0], [1, 0.28], [1, 1]]],
  V: [[[0, 1], [0.5, 0], [1, 1]]],
  1: [[[0.2, 0.78], [0.5, 1], [0.5, 0]], [[0.15, 0], [0.85, 0]]],
  2: [[[0, 0.78], [0.28, 1], [0.72, 1], [1, 0.76], [0, 0], [1, 0]]],
  3: [[[0, 0.86], [0.28, 1], [0.72, 1], [1, 0.77], [0.7, 0.53], [0.4, 0.53]], [[0.7, 0.53], [1, 0.27], [0.72, 0], [0.28, 0], [0, 0.16]]],
  4: [[[0.75, 0], [0.75, 1], [0, 0.3], [1, 0.3]]],
};

export const canSpell = (text: string): boolean => [...text].every((letter) => letter === ' ' || letter in LETTERS);

export const wideOf = (text: string, letter: number = SIGN_LOOK.letter): number => letter * (text.length * SIGN_LOOK.slender + (text.length - 1) * SIGN_LOOK.apart);

export type Reads = readonly [ahead: number, aside: number];

export function wordPieces(text: string, [x, y, z]: Place, reads: Reads, letter: number = SIGN_LOOK.letter): readonly Piece[] {
  if (!canSpell(text)) throw new Error(`"${text}" has a letter that nobody has drawn`);
  const spot = (along: number, high: number): Place => [x + reads[0] * along, y + high, z + reads[1] * along];
  return [...text].flatMap((sign, index) => (LETTERS[sign] ?? []).flatMap((stroke) => stroke.slice(1).map((end, step): Piece => {
    const start = stroke[step]!;
    const from = -wideOf(text, letter) / 2 + index * letter * (SIGN_LOOK.slender + SIGN_LOOK.apart);
    const [here, there] = [start, end].map(([along, high]) => spot(from + along * letter * SIGN_LOOK.slender, high * letter)) as [Place, Place];
    return { form: 'strut', at: here, to: [there[0] - here[0], there[1] - here[1], there[2] - here[2]], thick: SIGN_LOOK.thick * (letter / SIGN_LOOK.letter), finish: 'strip', seen: 'detail', isSoft: true };
  })));
}

export function boardPieces(text: string, [x, y, z]: Place, reads: Reads, faces: readonly (1 | -1)[], letter: number = SIGN_LOOK.letter): readonly Piece[] {
  const { pad, thick, proud } = SIGN_LOOK.board;
  const [long, tall] = [wideOf(text, letter) / 2 + pad, letter + 2 * pad];
  const half = (along: number, across: number): readonly [number, number] => (reads[0] !== 0 ? [along, across] : [across, along]);
  const out: Reads = [-reads[1], reads[0]];
  return [
    { form: 'box', at: [x, y, z], half: half(long, thick), tall, finish: 'enamel', seen: 'whole', isSoft: true },
    ...[0, tall].map((high): Piece => ({ form: 'box', at: [x, y + high - 0.04, z], half: half(long + 0.05, thick + 0.05), tall: 0.08, finish: 'gilt', seen: 'whole', isSoft: true })),
    ...faces.flatMap((face) => wordPieces(text, [x + out[0] * face * (thick + proud), y + pad, z + out[1] * face * (thick + proud)], [reads[0] * face, reads[1] * face], letter)),
  ];
}

export interface Finger {
  readonly text: string;
  readonly toward: Reads;
}

export function fingerPost(at: Place, fingers: readonly Finger[]): Piece {
  const { post: { radius, first, apart, tall }, letter, board: { pad, thick, tip } } = SIGN_LOOK;
  const top = first + fingers.length * apart + tall;
  return blockOf('finger post', at, [
    { form: 'turned', at: [0, 0, 0], profile: [[radius * 3.2, 0], [radius * 3.2, 0.14], [radius * 1.5, 0.4], [radius, 0.7], [radius, top - 0.3], [radius * 2, top - 0.15], [0, top]], finish: 'gilt', seen: 'whole' },
    ...fingers.flatMap(({ text, toward: [ahead, aside] }, index): readonly Piece[] => {
      const long = wideOf(text) / 2 + pad;
      const y = first + index * apart;
      const middle = radius + long;
      const end = radius + 2 * long;
      const reads: Reads = ahead !== 0 ? [1, 0] : [0, 1];
      const tall = letter + 2 * pad;
      const arrow = ([[0, 0], [0, tall]] as const).map(([, high]): Piece => ({ form: 'strut', at: [ahead * end, y + high, aside * end], to: [ahead * tip, tall / 2 - high, aside * tip], thick, finish: 'gilt', seen: 'whole', isSoft: true }));
      return [...boardPieces(text, [ahead * middle, y, aside * middle], reads, [1, -1]), ...arrow];
    }),
  ]);
}
