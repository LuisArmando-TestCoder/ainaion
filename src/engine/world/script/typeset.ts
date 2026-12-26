/** @central Sets a text in knitted signs: which sign stands where on which line, for a given number of lines. Lines are broken between words or after a hyphen; a word too long for a page is cut with a hyphen of its own. Lines come out as even in length as the words allow. Everything is in letter heights, from the top left of the text. */
import { canWrite, LETTER_TOP, SCRIPT, SPACE_WIDTH } from './knit.ts';

export const SETTING = { apart: 0.1, line: 1.4 } as const;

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

const signsOf = (text: string): readonly string[] => [...text.toLowerCase()];
const widthOf = (sign: string): number => SCRIPT[sign]!.width + SETTING.apart;
export const textWidth = (text: string): number => signsOf(text).reduce((sum, sign) => sum + (sign === ' ' ? SPACE_WIDTH : widthOf(sign)), -SETTING.apart);

export const textHeight = (lines: number): number => (lines - 1) * SETTING.line + LETTER_TOP;

const wordsOf = (text: string): readonly string[] => text.split(/\s+|(?<=-)/).filter(Boolean);
const joined = (line: string, word: string): string => (line.endsWith('-') ? line + word : `${line} ${word}`);

function filled(words: readonly string[], widest: number): readonly string[] {
  return words.reduce<string[]>((lines, word) => {
    const longer = lines.length > 0 ? joined(lines.at(-1)!, word) : word;
    return lines.length > 0 && textWidth(longer) <= widest ? [...lines.slice(0, -1), longer] : [...lines, word];
  }, []);
}

export function brokenInto(text: string, most: number): readonly string[] {
  const words = wordsOf(text);
  let [low, high] = [Math.max(0, ...words.map(textWidth)), textWidth(text)];
  for (let step = 0; step < 20; step++) {
    const middle = (low + high) / 2;
    if (filled(words, middle).length <= most) high = middle;
    else low = middle;
  }
  return filled(words, high);
}

function cutToFit(word: string, widest: number): readonly string[] {
  if (textWidth(word) <= widest) return [word];
  const letters = signsOf(word);
  const fits = letters.findLastIndex((_, index) => textWidth(`${letters.slice(0, index + 1).join('')}-`) <= widest) + 1;
  if (fits < 1) throw new Error(`Not even one sign of "${word}" fits on a line`);
  return [`${letters.slice(0, fits).join('')}-`, ...cutToFit(letters.slice(fits).join(''), widest)];
}

export function brokenAt(text: string, widest: number): readonly string[] {
  return filled(wordsOf(text).flatMap((word) => cutToFit(word, widest)), widest);
}

export function typeset(lines: readonly string[]): SetText {
  const wrong = lines.find((line) => !canWrite(line));
  if (wrong !== undefined) throw new Error(`Yarndings has no sign for something in "${wrong}"`);
  const width = Math.max(0, ...lines.map(textWidth));
  const signs = lines.flatMap((text, line) => {
    let x = (width - textWidth(text)) / 2;
    return signsOf(text).flatMap((sign): SetSign[] => {
      const at = x;
      x += sign === ' ' ? SPACE_WIDTH : widthOf(sign);
      return sign === ' ' ? [] : [{ sign, x: at, line }];
    });
  });
  return { signs, width, lines: lines.length };
}
