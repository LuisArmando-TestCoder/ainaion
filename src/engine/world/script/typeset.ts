/** @central Sets a text in one of the letterings: which sign stands where on which line, for a given number of lines. Lines are broken between words or after a hyphen; a word too long for a page is cut with a hyphen of its own. Lines come out as even in length as the words allow. Everything is in letter heights, from the top left of the text. */
import { canWrite, type Lettering, signOf, SIGNS } from './lettering.ts';

export interface SetSign {
  readonly sign: string;
  readonly x: number;
  readonly line: number;
}

export interface SetText {
  readonly signs: readonly SetSign[];
  readonly width: number;
  readonly lines: number;
}

const lettersOf = (text: string): readonly string[] => [...text.toLowerCase()];
const stepOf = (lettering: Lettering, letter: string): number => (letter === ' ' ? lettering.space : SIGNS[signOf(lettering, letter)]!.width + lettering.apart);
export const textWidth = (lettering: Lettering, text: string): number => lettersOf(text).reduce((sum, letter) => sum + stepOf(lettering, letter), -lettering.apart);

export const textHeight = ({ line, top, below }: Lettering, lines: number): number => (lines - 1) * line + top + below;

const wordsOf = (text: string): readonly string[] => text.split(/\s+|(?<=-)/).filter(Boolean);
const joined = (line: string, word: string): string => (line.endsWith('-') ? line + word : `${line} ${word}`);

function filled(lettering: Lettering, words: readonly string[], widest: number): readonly string[] {
  return words.reduce<string[]>((lines, word) => {
    const longer = lines.length > 0 ? joined(lines.at(-1)!, word) : word;
    return lines.length > 0 && textWidth(lettering, longer) <= widest ? [...lines.slice(0, -1), longer] : [...lines, word];
  }, []);
}

export function brokenInto(lettering: Lettering, text: string, most: number): readonly string[] {
  const words = wordsOf(text);
  let [low, high] = [Math.max(0, ...words.map((word) => textWidth(lettering, word))), textWidth(lettering, text)];
  for (let step = 0; step < 20; step++) {
    const middle = (low + high) / 2;
    if (filled(lettering, words, middle).length <= most) high = middle;
    else low = middle;
  }
  return filled(lettering, words, high);
}

function cutToFit(lettering: Lettering, word: string, widest: number): readonly string[] {
  if (textWidth(lettering, word) <= widest) return [word];
  const letters = lettersOf(word);
  const fits = letters.findLastIndex((_, index) => textWidth(lettering, `${letters.slice(0, index + 1).join('')}-`) <= widest) + 1;
  if (fits < 1) throw new Error(`Not even one sign of "${word}" fits on a line`);
  return [`${letters.slice(0, fits).join('')}-`, ...cutToFit(lettering, letters.slice(fits).join(''), widest)];
}

export function brokenAt(lettering: Lettering, text: string, widest: number): readonly string[] {
  return filled(lettering, wordsOf(text).flatMap((word) => cutToFit(lettering, word, widest)), widest);
}

export function typeset(lettering: Lettering, lines: readonly string[]): SetText {
  const wrong = lines.find((line) => !canWrite(lettering, line));
  if (wrong !== undefined) throw new Error(`The ${lettering.name} letters have no sign for something in "${wrong}"`);
  const width = Math.max(0, ...lines.map((line) => textWidth(lettering, line)));
  const signs = lines.flatMap((text, line) => {
    let x = (width - textWidth(lettering, text)) / 2;
    return lettersOf(text).flatMap((letter): SetSign[] => {
      const at = x;
      x += stepOf(lettering, letter);
      return letter === ' ' ? [] : [{ sign: signOf(lettering, letter), x: at, line }];
    });
  });
  return { signs, width, lines: lines.length };
}
