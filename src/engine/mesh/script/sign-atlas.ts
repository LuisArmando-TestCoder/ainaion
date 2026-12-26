/** @central One picture with every sign of the cave alphabet in it. A texel holds how far it is from the paint, so letters stay sharp from near and may glow at their edges, and smaller copies keep far writing calm. SIGN_ATLAS.spread is how far around the paint the distance is known, in letter heights. */
import type { Patient } from '../../math/patience.ts';
import { LETTER_TOP, BELOW_LINE, SCRIPT } from '../../world/script/alphabet.ts';
import { inkField } from '../../world/script/ink-field.ts';

export const SIGN_ATLAS = { perLetter: 112, margin: 0.15, spread: 0.12, width: 1024, copies: 4 } as const;

export interface SignPlace {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface SignAtlas {
  readonly width: number;
  readonly height: number;
  readonly copies: readonly Uint8Array<ArrayBuffer>[];
}

const { perLetter, margin, width: WIDTH, spread } = SIGN_ATLAS;
export const SIGN_FRAME = { top: LETTER_TOP + 0.09, bottom: -BELOW_LINE - 0.06, aside: margin } as const;
const COARSEST = 2 ** (SIGN_ATLAS.copies - 1);
const rounded = (texels: number): number => Math.ceil(texels / COARSEST) * COARSEST;
const TALL = rounded((SIGN_FRAME.top - SIGN_FRAME.bottom) * perLetter);

interface Cell {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
}

function packed(): { readonly cells: ReadonlyMap<string, Cell>; readonly height: number } {
  const cells = new Map<string, Cell>();
  let [x, y] = [0, 0];
  for (const [sign, { width }] of Object.entries(SCRIPT)) {
    const wide = rounded((width + 2 * margin) * perLetter);
    if (x + wide > WIDTH) [x, y] = [0, y + TALL];
    cells.set(sign, { x, y, wide });
    x += wide;
  }
  return { cells, height: y + TALL };
}

const { cells: CELLS, height: HEIGHT } = packed();

export function signPlace(sign: string): SignPlace {
  const { x, y } = CELLS.get(sign)!;
  const across = (SCRIPT[sign]!.width + 2 * margin) * perLetter;
  return { left: x / WIDTH, top: y / HEIGHT, right: (x + across) / WIDTH, bottom: (y + (SIGN_FRAME.top - SIGN_FRAME.bottom) * perLetter) / HEIGHT };
}

function halved(from: Uint8Array, width: number, height: number): Uint8Array<ArrayBuffer> {
  const half = new Uint8Array((width / 2) * (height / 2));
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const at = y * width + x;
      half[(y / 2) * (width / 2) + x / 2] = (from[at]! + from[at + 1]! + from[at + width]! + from[at + width + 1]! + 2) >> 2;
    }
  }
  return half;
}

export function* bakeSignsPatiently(): Patient<SignAtlas> {
  const finest = new Uint8Array(WIDTH * HEIGHT);
  for (const [sign, { x: left, y: top, wide }] of CELLS) {
    const paint = inkField(SCRIPT[sign]!);
    for (let y = 0; y < TALL; y++) {
      for (let x = 0; x < wide; x++) {
        const metres = paint([(x + 0.5) / perLetter - margin, SIGN_FRAME.top - (y + 0.5) / perLetter]);
        finest[(top + y) * WIDTH + left + x] = Math.round(255 * Math.max(0, Math.min(1, 0.5 - metres / (2 * spread))));
      }
    }
    yield;
  }
  const copies = [finest as Uint8Array<ArrayBuffer>];
  for (let copy = 1; copy < SIGN_ATLAS.copies; copy++) copies.push(halved(copies[copy - 1]!, WIDTH >> (copy - 1), HEIGHT >> (copy - 1)));
  return { width: WIDTH, height: HEIGHT, copies };
}
