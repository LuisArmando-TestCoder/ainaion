/** @central Sets a text in the cave alphabet: which sign stands where on which line, for a given number of lines. Lines are broken only between words or after a hyphen, and come out as even in length as the words allow. Everything is in letter heights, from the top left of the text. */
import { LETTER_TOP, BELOW_LINE, canWrite, SCRIPT, SPACE_WIDTH } from './alphabet.ts';

export const SETTING = { apart: 0.13, line: 1.42 } as const;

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

export const textHeight = (lines: number): number => (lines - 1) * SETTING.line + LETTER_TOP + BELOW_LINE;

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

export function brokenAt(text: string, widest: number): readonly string[] {
  return filled(wordsOf(text), widest);
}

export function typeset(lines: readonly string[]): SetText {
  const wrong = lines.find((line) => !canWrite(line));
  if (wrong !== undefined) throw new Error(`The cave alphabet has no sign for something in "${wrong}"`);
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
