/** @central One picture with every sign the caves are written with in it. A texel holds how far it is from the paint, so signs stay sharp from near and may glow at their edges, and smaller copies keep far writing calm. SIGN_ATLAS.spread is how far around the paint the distance is known, in letter heights. */
import type { Patient } from '../../math/patience.ts';
import { type Sign, SIGNS } from '../../world/script/lettering.ts';

export const SIGN_ATLAS = { perLetter: 120, margin: 0.15, spread: 0.12, width: 1024, copies: 4 } as const;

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
const ABOVE_AND_BELOW = 0.1;

export interface SignFrame {
  readonly top: number;
  readonly bottom: number;
  readonly aside: number;
  readonly wide: number;
  readonly tall: number;
}

export function signFrame(sign: string): SignFrame {
  const { lettering, width }: Sign = SIGNS[sign]!;
  const [top, bottom] = [lettering.top + ABOVE_AND_BELOW, -lettering.below - ABOVE_AND_BELOW];
  return { top, bottom, aside: margin, wide: width + 2 * margin, tall: top - bottom };
}

const COARSEST = 2 ** (SIGN_ATLAS.copies - 1);
const rounded = (texels: number): number => Math.ceil(texels / COARSEST) * COARSEST;
const TALL = Math.max(...Object.keys(SIGNS).map((sign) => rounded(signFrame(sign).tall * perLetter)));

interface Cell {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
}

function packed(): { readonly cells: ReadonlyMap<string, Cell>; readonly height: number } {
  const cells = new Map<string, Cell>();
  let [x, y] = [0, 0];
  for (const sign of Object.keys(SIGNS)) {
    const wide = rounded(signFrame(sign).wide * perLetter);
    if (x + wide > WIDTH) [x, y] = [0, y + TALL];
    cells.set(sign, { x, y, wide });
    x += wide;
  }
  return { cells, height: y + TALL };
}

const { cells: CELLS, height: HEIGHT } = packed();

export function signPlace(sign: string): SignPlace {
  const { x, y } = CELLS.get(sign)!;
  const { wide, tall } = signFrame(sign);
  return { left: x / WIDTH, top: y / HEIGHT, right: (x + wide * perLetter) / WIDTH, bottom: (y + tall * perLetter) / HEIGHT };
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
    const paint = SIGNS[sign]!.field();
    const frame = signFrame(sign);
    for (let y = 0; y < TALL; y++) {
      for (let x = 0; x < wide; x++) {
        const metres = paint((x + 0.5) / perLetter - margin, frame.top - (y + 0.5) / perLetter);
        finest[(top + y) * WIDTH + left + x] = Math.round(255 * Math.max(0, Math.min(1, 0.5 - metres / (2 * spread))));
      }
    }
    yield;
  }
  const copies = [finest as Uint8Array<ArrayBuffer>];
  for (let copy = 1; copy < SIGN_ATLAS.copies; copy++) copies.push(halved(copies[copy - 1]!, WIDTH >> (copy - 1), HEIGHT >> (copy - 1)));
  return { width: WIDTH, height: HEIGHT, copies };
}
