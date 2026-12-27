/** @central Sets a clue on something flat: a stone, a white wall or a plate of the ship. `at` is the middle of the text; whoever reads looks against `out`, with `up` over the lines. */
import { cross, type Vec3 } from '../../math/vec3.ts';
import type { WallSign } from '../cave/cave-writing.ts';
import { KNITTED, SIGNS } from '../script/lettering.ts';
import { brokenInto, type SetText, textHeight, typeset } from '../script/typeset.ts';

export interface FlatPlace {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly out: Vec3;
}

export interface FlatText {
  readonly message: string;
  readonly text: SetText;
  readonly letter: number;
  readonly wide: number;
  readonly tall: number;
}

const MOST_LINES = 8;

export function fittedTo(message: string, letter: number, widest: number): FlatText {
  const settings = Array.from({ length: MOST_LINES }, (_, index) => typeset(KNITTED, brokenInto(KNITTED, message, index + 1)));
  const text = settings.find(({ width }) => width * letter <= widest);
  if (!text) throw new Error(`"${message}" has no room in ${widest} metres`);
  return { message, text, letter, wide: text.width * letter, tall: textHeight(KNITTED, text.lines) * letter };
}

export function writeFlat({ message, text, letter, tall }: FlatText, { at, up, out }: FlatPlace): readonly WallSign[] {
  const across = cross(up, out);
  return text.signs.map(({ sign, x, line }): WallSign => {
    const aside = (x - text.width / 2 + SIGNS[sign]!.width / 2) * letter;
    const over = tall / 2 - letter - line * KNITTED.line * letter;
    const spot = [0, 1, 2].map((axis) => at[axis]! + across[axis]! * aside + up[axis]! * over) as unknown as Vec3;
    return { sign, at: spot, across, up, out, size: letter, phase: aside, message };
  });
}
