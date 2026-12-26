/** @central The alphabet of the caves: the 26 Latin letters, drawn as a hybrid of two crafts. What is straight in a Latin letter is woven, in stairs and diamonds, as the geometry of a Navajo blanket; what is round is knotted, as Celtic interlace. No sign is a ceremonial figure of either people, and none is a cross. A letter stands on y = 0 and is one unit tall. */
import { type Drawing, type Gem, knot, type PaintPoint, RIBBON, stairs, type Strand, thread } from './strands.ts';

export const LATIN = 'abcdefghijklmnopqrstuvwxyz';
export const MARKS = '.,!?:;-\'';
export const LETTER_TOP = 1.02;
export const BELOW_LINE = 0.18;

const drawing = (width: number, strands: readonly Strand[], gems: readonly Gem[] = []): Drawing => ({ width, strands, gems });
const gem = (x: number, y: number, radius = 0.1): Gem => ({ at: [x, y], radius });
const stem = (x: number, from = 0.07, to = 0.93): Strand => thread([[x, from], [x, to]]);
const { thin } = RIBBON;


const LETTERS: Readonly<Record<string, Drawing>> = {
  a: drawing(0.94, [stairs([0.1, 0.07], [0.4, 0.93], 3), stairs([0.84, 0.07], [0.54, 0.93], 3), knot([[0.04, 0.3], [0.2, 0.35], [0.4, 0.27], [0.54, 0.27], [0.74, 0.35], [0.9, 0.3]], RIBBON.half * 0.85), thread([[0.4, 0.93], [0.54, 0.93]])]),
  b: drawing(0.8, [stem(0.17), knot([[0, 0.86], [0.17, 0.92], [0.42, 0.93], [0.6, 0.8], [0.52, 0.6], [0.32, 0.52], [0.17, 0.52]]), knot([[0.32, 0.52], [0.56, 0.45], [0.71, 0.28], [0.58, 0.1], [0.38, 0.06], [0.17, 0.08], [0, 0.14]])]),
  c: drawing(0.78, [knot([[0.6, 0.62], [0.72, 0.74], [0.62, 0.9], [0.4, 0.94], [0.17, 0.8], [0.09, 0.5], [0.17, 0.2], [0.4, 0.06], [0.62, 0.1], [0.72, 0.26], [0.6, 0.38]])]),
  d: drawing(0.82, [stem(0.15), knot([[-0.02, 0.84], [0.15, 0.92], [0.4, 0.92], [0.65, 0.76], [0.73, 0.5], [0.65, 0.24], [0.4, 0.08], [0.15, 0.08], [-0.02, 0.16]])]),
  e: drawing(0.72, [thread([[0.62, 0.93], [0.12, 0.93], [0.12, 0.07], [0.62, 0.07]]), knot([[-0.03, 0.44], [0.12, 0.5], [0.3, 0.52], [0.46, 0.44], [0.56, 0.52], [0.46, 0.6], [0.36, 0.52]], 0.055)]),
  f: drawing(0.7, [thread([[0.62, 0.93], [0.12, 0.93], [0.12, 0.07]]), knot([[-0.03, 0.44], [0.12, 0.5], [0.3, 0.52], [0.46, 0.44], [0.56, 0.52], [0.46, 0.6], [0.36, 0.52]], 0.055)]),
  g: drawing(0.82, [knot([[0.62, 0.68], [0.72, 0.8], [0.6, 0.93], [0.38, 0.93], [0.16, 0.78], [0.09, 0.5], [0.17, 0.2], [0.4, 0.06], [0.62, 0.12], [0.73, 0.32], [0.62, 0.5], [0.42, 0.42]])]),
  h: drawing(0.8, [stem(0.12), stem(0.68), knot([[-0.02, 0.6], [0.12, 0.54], [0.3, 0.4], [0.42, 0.5], [0.3, 0.62], [0.44, 0.62], [0.68, 0.46], [0.82, 0.4]])]),
  i: drawing(0.34, [stem(0.17)], [gem(0.17, 0.5, 0.15)]),
  j: drawing(0.62, [thread([[0.24, 0.93], [0.5, 0.93], [0.5, 0.34]]), knot([[0.5, 0.34], [0.46, 0.13], [0.28, 0.06], [0.11, 0.16], [0.13, 0.32], [0.25, 0.33]])]),
  k: drawing(0.8, [stem(0.12), stairs([0.3, 0.5], [0.7, 0.93], 3), stairs([0.3, 0.5], [0.7, 0.07], 3), thread([[0.12, 0.5], [0.3, 0.5]])]),
  l: drawing(0.68, [thread([[0.12, 0.93], [0.12, 0.07], [0.6, 0.07]]), knot([[0.6, 0.07], [0.62, 0.2], [0.5, 0.27]], thin)]),
  m: drawing(1.02, [stem(0.1), stem(0.92), stairs([0.1, 0.93], [0.51, 0.34], 3), stairs([0.92, 0.93], [0.51, 0.34], 3)]),
  n: drawing(0.86, [stem(0.12), stem(0.74), stairs([0.12, 0.93], [0.74, 0.07], 4)]),
  o: drawing(0.86, [knot([[0.43, 0.94], [0.7, 0.8], [0.78, 0.5], [0.7, 0.2], [0.43, 0.06], [0.16, 0.2], [0.08, 0.5], [0.16, 0.8], [0.43, 0.94]])], [gem(0.43, 0.5, 0.13)]),
  p: drawing(0.74, [stem(0.15), knot([[-0.02, 0.84], [0.15, 0.92], [0.42, 0.93], [0.62, 0.82], [0.64, 0.62], [0.46, 0.46], [0.15, 0.46], [-0.02, 0.52]])]),
  q: drawing(0.9, [knot([[0.43, 0.94], [0.7, 0.8], [0.78, 0.5], [0.7, 0.2], [0.43, 0.06], [0.16, 0.2], [0.08, 0.5], [0.16, 0.8], [0.43, 0.94]]), stairs([0.48, 0.32], [0.82, 0], 2)], [gem(0.4, 0.56, 0.11)]),
  r: drawing(0.78, [stem(0.15), knot([[-0.02, 0.84], [0.15, 0.92], [0.42, 0.93], [0.61, 0.82], [0.61, 0.62], [0.42, 0.48], [0.15, 0.48], [-0.02, 0.54]]), stairs([0.4, 0.46], [0.68, 0.07], 2)]),
  s: drawing(0.72, [knot([[0.52, 0.72], [0.63, 0.82], [0.52, 0.93], [0.32, 0.93], [0.13, 0.82], [0.13, 0.65], [0.35, 0.51], [0.57, 0.37], [0.59, 0.18], [0.42, 0.06], [0.2, 0.07], [0.09, 0.18], [0.2, 0.28]])]),
  t: drawing(0.78, [thread([[0.09, 0.8], [0.09, 0.93], [0.69, 0.93], [0.69, 0.8]]), thread([[0.39, 0.93], [0.39, 0.07]])]),
  u: drawing(0.8, [thread([[0.12, 0.93], [0.12, 0.36]]), thread([[0.68, 0.93], [0.68, 0.36]]), knot([[0.12, 0.36], [0.17, 0.14], [0.4, 0.06], [0.63, 0.14], [0.68, 0.36]])]),
  v: drawing(0.86, [stairs([0.1, 0.93], [0.43, 0.07], 3), stairs([0.76, 0.93], [0.43, 0.07], 3)]),
  w: drawing(1.16, [stairs([0.1, 0.93], [0.34, 0.07], 2), stairs([0.58, 0.8], [0.34, 0.07], 2), stairs([0.58, 0.8], [0.82, 0.07], 2), stairs([1.06, 0.93], [0.82, 0.07], 2)]),
  x: drawing(0.84, [knot([[0.1, 0.9], [0.24, 0.84], [0.35, 0.66], [0.37, 0.5], [0.35, 0.34], [0.24, 0.16], [0.1, 0.1]]), knot([[0.74, 0.9], [0.6, 0.84], [0.49, 0.66], [0.47, 0.5], [0.49, 0.34], [0.6, 0.16], [0.74, 0.1]])], [gem(0.42, 0.5, 0.13)]),
  y: drawing(0.84, [stairs([0.1, 0.93], [0.42, 0.44], 2), stairs([0.74, 0.93], [0.42, 0.44], 2), thread([[0.42, 0.44], [0.42, 0.07]])]),
  z: drawing(0.78, [thread([[0.1, 0.93], [0.66, 0.93]]), stairs([0.66, 0.93], [0.12, 0.07], 4), thread([[0.12, 0.07], [0.68, 0.07]])]),
};

const SIGNS: Readonly<Record<string, Drawing>> = {
  '.': drawing(0.26, [], [gem(0.13, 0.1)]),
  ',': drawing(0.26, [thread([[0.13, 0.08], [0.13, -0.02], [0.05, -0.02], [0.05, -0.1]], thin)], [gem(0.13, 0.1)]),
  ':': drawing(0.26, [], [gem(0.13, 0.2), gem(0.13, 0.7)]),
  ';': drawing(0.26, [thread([[0.13, 0.08], [0.13, -0.02], [0.05, -0.02], [0.05, -0.1]], thin)], [gem(0.13, 0.1), gem(0.13, 0.7)]),
  '!': drawing(0.3, [stem(0.15, 0.4)], [gem(0.15, 0.12, 0.11)]),
  '?': drawing(0.66, [knot([[0.12, 0.7], [0.14, 0.86], [0.34, 0.94], [0.54, 0.82], [0.52, 0.62], [0.33, 0.5], [0.33, 0.34]])], [gem(0.33, 0.12, 0.11)]),
  '-': drawing(0.46, [thread([[0.08, 0.5], [0.38, 0.5]])]),
  '\'': drawing(0.24, [thread([[0.12, 0.93], [0.12, 0.76]], thin)]),
};

const turnedPoints = (count: number, radius: (turn: number) => number, from = 0): readonly PaintPoint[] =>
  Array.from({ length: count + 1 }, (_, index): PaintPoint => {
    const turn = from + (index / count) * 2 * Math.PI;
    return [0.68 + radius(turn) * Math.cos(turn), 0.5 + radius(turn) * Math.sin(turn)];
  });

const windingRound = (turns: number, lobes: number, reach: number, swing: number, count: number): Strand =>
  knot(Array.from({ length: count + 1 }, (_, index): PaintPoint => {
    const turn = ((index % count) / count) * 2 * Math.PI * turns + 0.017;
    const radius = reach + swing * Math.cos((lobes / turns) * turn);
    return [0.68 + radius * Math.cos(turn), 0.5 + radius * Math.sin(turn)];
  }), 0.05);

const steppedDiamond = (reach: number, steps: number): Strand => {
  const each = reach / steps;
  const quarter = (sx: number, sy: number, isUp: boolean): readonly PaintPoint[] => {
    const points = Array.from({ length: steps }, (_, step): readonly PaintPoint[] => {
      const [out, up] = [reach - each * step, each * (step + 0.5)];
      return [[0.68 + sx * out, 0.5 + sy * up - sy * each * 0.5], [0.68 + sx * out, 0.5 + sy * (up + each * 0.5)]];
    }).flat();
    return isUp ? points : [...points].reverse();
  };
  const loop = [...quarter(1, 1, true), ...quarter(-1, 1, false), ...quarter(-1, -1, true), ...quarter(1, -1, false)];
  return thread([...loop, loop[0]!], thin);
};

const EMBLEMS: Readonly<Record<string, Drawing>> = {
  '◆': drawing(1.36, [steppedDiamond(0.52, 5), windingRound(2, 5, 0.19, 0.09, 40)], [gem(0.68, 0.5, 0.075)]),
  '◎': drawing(1.36, [windingRound(3, 8, 0.36, 0.14, 72)], [gem(0.68, 0.5, 0.17)]),
  '❖': drawing(1.36, [knot(turnedPoints(24, () => 0.33), 0.05), windingRound(2, 7, 0.36, 0.14, 56)], [gem(0.68, 0.5, 0.2)]),
};

export const SPACE_WIDTH = 0.5;
export const SCRIPT: Readonly<Record<string, Drawing>> = { ...LETTERS, ...SIGNS, ...EMBLEMS };

export const canWrite = (text: string): boolean => [...text.toLowerCase()].every((sign) => sign === ' ' || sign in SCRIPT);
