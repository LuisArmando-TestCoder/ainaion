/** @central The dressed stone round a window of the rift: an arch of cut blocks with a sill. Every block was set by hand, so each stands out by its own, and its edges are worn round where a hand or a shutter met them; the sill is hollowed by the elbows that leaned on it. The whole reaches from the face it shows back into the wall, and the opening itself, through which the shader looks into the room. One body serves every window: x and y are in metres of a window of size one, `rooted` is 0 at the face and 1 deep in the wall, and `juts` is how far a corner stands out before the face. */
import { diceOf } from '../../world/dice.ts';
import { WINDOW_SHAPE } from '../../world/roots/window-shape.ts';

export const WINDOW_FRAME = { arch: 14, courses: 3, blocks: 7, floats: 8, worn: 0.022, stands: [0.006, 0.03], hollow: { steps: 6, by: 0.014 }, seed: 733 } as const;
export const WINDOW_PART = { stone: 0, opening: 1 } as const;

type Flat = readonly [x: number, y: number];
type Corner = readonly [x: number, y: number, rooted: number, juts: number];
type Facing = readonly [x: number, y: number, z: number];

const { half, tall, stone, sill } = WINDOW_SHAPE;

const { arch, courses, blocks, worn, stands, hollow, seed } = WINDOW_FRAME;
const PER_BLOCK = arch / blocks;

const archOf = (wide: number): readonly Flat[] => {
  const spring = tall - half;
  const jamb = Array.from({ length: courses }, (_, course): number => (spring * course) / courses);
  const round = Array.from({ length: arch + 1 }, (_, step): Flat => {
    const turn = (Math.PI * step) / arch;
    return [wide * Math.cos(turn), spring + wide * Math.sin(turn)];
  });
  return [...jamb.map((y): Flat => [wide, y]), ...round, ...jamb.toReversed().map((y): Flat => [-wide, y])];
};

const blockOf = (span: number): number => (span < courses ? span : span < courses + arch ? courses + Math.floor((span - courses) / PER_BLOCK) : span - arch + blocks);
const standsOut = Array.from({ length: 2 * courses + blocks }, chanceOf).map((share) => stands[0] + (stands[1] - stands[0]) * share);

function chanceOf(_: unknown, block: number): number {
  return diceOf(seed, block)();
}

export function windowFrame(): Float32Array<ArrayBuffer> {
  const floats: number[] = [];
  const quad = (corners: readonly [Corner, Corner, Corner, Corner], facing: Facing, part: number): void => {
    for (const which of [0, 1, 2, 0, 2, 3] as const) floats.push(...corners[which], ...facing, part);
  };
  const [inner, innerFace, outerFace, outer] = [archOf(half), archOf(half + worn), archOf(half + stone - worn), archOf(half + stone)];
  for (let at = 0; at < inner.length - 1; at++) {
    const out = standsOut[blockOf(at)]!;
    const [a, b, c, d] = [inner[at]!, outer[at]!, outer[at + 1]!, inner[at + 1]!];
    const [e, g, h, i] = [innerFace[at]!, outerFace[at]!, outerFace[at + 1]!, innerFace[at + 1]!];
    const long = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const [x, y] = [(c[1] - b[1]) / long, (b[0] - c[0]) / long];
    quad([[...a, 0, 0], [...e, 0, out], [...i, 0, out], [...d, 0, 0]], [-x * Math.SQRT1_2, -y * Math.SQRT1_2, -Math.SQRT1_2], WINDOW_PART.stone);
    quad([[...e, 0, out], [...g, 0, out], [...h, 0, out], [...i, 0, out]], [0, 0, -1], WINDOW_PART.stone);
    quad([[...g, 0, out], [...b, 0, 0], [...c, 0, 0], [...h, 0, out]], [x * Math.SQRT1_2, y * Math.SQRT1_2, -Math.SQRT1_2], WINDOW_PART.stone);
    quad([[...b, 0, 0], [...b, 1, 0], [...c, 1, 0], [...c, 0, 0]], [x, y, 0], WINDOW_PART.stone);
    const beside = standsOut[blockOf(at + 1)];
    if (at + 2 < inner.length && beside !== undefined && beside !== out) {
      const side = Math.sign(out - beside) / long;
      quad([[...i, 0, out], [...h, 0, out], [...h, 0, beside], [...i, 0, beside]], [(c[0] - b[0]) * side, (c[1] - b[1]) * side, 0], WINDOW_PART.stone);
    }
  }
  for (let at = 0; at < inner.length / 2 - 1; at++) {
    const mirrored = inner.length - 1 - at;
    quad([[...inner[at]!, 0, 0], [...inner[at + 1]!, 0, 0], [...inner[mirrored - 1]!, 0, 0], [...inner[mirrored]!, 0, 0]], [0, 0, -1], WINDOW_PART.opening);
  }
  const wide = half + stone + sill.wider;
  const { juts } = sill;
  const leaned = Array.from({ length: hollow.steps + 1 }, (_, step): Flat => {
    const x = wide * ((2 * step) / hollow.steps - 1);
    return [x, -hollow.by * Math.max(0, 1 - (x / half) ** 2)];
  });
  leaned.slice(1).forEach((to, step) => {
    const from = leaned[step]!;
    const lower = ([x, y]: Flat): Flat => [x, y - worn];
    quad([[from[0], -sill.tall, 0, juts], [to[0], -sill.tall, 0, juts], [...lower(to), 0, juts], [...lower(from), 0, juts]], [0, 0, -1], WINDOW_PART.stone);
    quad([[...lower(from), 0, juts], [...lower(to), 0, juts], [...to, 0, juts - worn], [...from, 0, juts - worn]], [0, Math.SQRT1_2, -Math.SQRT1_2], WINDOW_PART.stone);
    quad([[...from, 0, juts - worn], [...to, 0, juts - worn], [to[0], 0, 1, 0], [from[0], 0, 1, 0]], [0, 1, 0], WINDOW_PART.stone);
  });
  quad([[-wide, -sill.tall, 0, juts], [-wide, -sill.tall, 1, 0], [wide, -sill.tall, 1, 0], [wide, -sill.tall, 0, juts]], [0, -1, 0], WINDOW_PART.stone);
  for (const side of [-1, 1]) quad([[side * wide, -sill.tall, 0, juts], [side * wide, 0, 0, juts], [side * wide, 0, 1, 0], [side * wide, -sill.tall, 1, 0]], [side, 0, 0], WINDOW_PART.stone);
  return Float32Array.from(floats);
}
