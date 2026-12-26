/** @central The two ways of writing in the caves, side by side: KNITTED is the font Yarndings 20, for the walls and for the sign that opens each chapter of the book, and WOVEN is the alphabet of straps and stairs, for the text of the book. A lettering says how its signs are set; SIGNS holds every sign of both under one name each, given by `signOf`. Everything is in letter heights. */
import { WOVEN_BELOW, WOVEN_SIGNS, WOVEN_TOP } from './alphabet.ts';
import { inkField } from './ink-field.ts';
import { KNITTED_SIGNS, knitField } from './knit.ts';

export const LATIN = 'abcdefghijklmnopqrstuvwxyz';
export const MARKS = '.,!?:;-\'';

export interface Lettering {
  readonly name: string;
  readonly top: number;
  readonly below: number;
  readonly space: number;
  readonly apart: number;
  readonly line: number;
}

export const KNITTED: Lettering = { name: 'knitted', top: 1, below: 0, space: 0.42, apart: 0.1, line: 1.4 };
export const WOVEN: Lettering = { name: 'woven', top: WOVEN_TOP, below: WOVEN_BELOW, space: 0.5, apart: 0.13, line: 1.42 };

export interface Sign {
  readonly lettering: Lettering;
  readonly width: number;
  readonly field: () => (x: number, y: number) => number;
}

export const signOf = ({ name }: Lettering, letter: string): string => `${name} ${letter}`;

const signsIn = <Drawn extends { readonly width: number }>(lettering: Lettering, drawn: Readonly<Record<string, Drawn>>, fieldOf: (drawing: Drawn) => (x: number, y: number) => number): readonly (readonly [string, Sign])[] =>
  Object.entries(drawn).map(([letter, drawing]) => [signOf(lettering, letter), { lettering, width: drawing.width, field: () => fieldOf(drawing) }]);

export const SIGNS: Readonly<Record<string, Sign>> = Object.fromEntries([
  ...signsIn(KNITTED, KNITTED_SIGNS, knitField),
  ...signsIn(WOVEN, WOVEN_SIGNS, (drawing) => {
    const paint = inkField(drawing);
    return (x, y) => paint([x, y]);
  }),
]);

export const EMBLEM = signOf(KNITTED, 'i');

export const canWrite = (lettering: Lettering, text: string): boolean => [...text.toLowerCase()].every((letter) => letter === ' ' || signOf(lettering, letter) in SIGNS);
