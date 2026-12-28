/** @central The dressed stone round a window of the rift: an arch of cut blocks with a sill, reaching from the face it shows back into the wall, and the opening itself, through which the shader looks into the room. One body serves every window: x and y are in metres of a window of size one, `rooted` is 0 at the face and 1 deep in the wall, and `juts` is how far a corner stands out before the face. */
import { WINDOW_SHAPE } from '../../world/roots/window-shape.ts';

export const WINDOW_FRAME = { arch: 14, floats: 8 } as const;
export const WINDOW_PART = { stone: 0, opening: 1 } as const;

type Flat = readonly [x: number, y: number];
type Corner = readonly [x: number, y: number, rooted: number, juts: number];
type Facing = readonly [x: number, y: number, z: number];

const { half, tall, stone, sill } = WINDOW_SHAPE;

const archOf = (wide: number): readonly Flat[] => {
  const spring = tall - half;
  const round = Array.from({ length: WINDOW_FRAME.arch + 1 }, (_, step): Flat => {
    const turn = (Math.PI * step) / WINDOW_FRAME.arch;
    return [wide * Math.cos(turn), spring + wide * Math.sin(turn)];
  });
  return [[wide, 0], ...round, [-wide, 0]];
};

export function windowFrame(): Float32Array<ArrayBuffer> {
  const floats: number[] = [];
  const quad = (corners: readonly [Corner, Corner, Corner, Corner], facing: Facing, part: number): void => {
    for (const which of [0, 1, 2, 0, 2, 3] as const) floats.push(...corners[which], ...facing, part);
  };
  const [inner, outer] = [archOf(half), archOf(half + stone)];
  for (let at = 0; at < inner.length - 1; at++) {
    const [a, b, c, d] = [inner[at]!, outer[at]!, outer[at + 1]!, inner[at + 1]!];
    quad([[...a, 0, 0], [...b, 0, 0], [...c, 0, 0], [...d, 0, 0]], [0, 0, -1], WINDOW_PART.stone);
    const long = Math.hypot(c[0] - b[0], c[1] - b[1]);
    quad([[...b, 0, 0], [...b, 1, 0], [...c, 1, 0], [...c, 0, 0]], [(c[1] - b[1]) / long, (b[0] - c[0]) / long, 0], WINDOW_PART.stone);
  }
  for (let at = 0; at < inner.length / 2 - 1; at++) {
    const mirrored = inner.length - 1 - at;
    quad([[...inner[at]!, 0, 0], [...inner[at + 1]!, 0, 0], [...inner[mirrored - 1]!, 0, 0], [...inner[mirrored]!, 0, 0]], [0, 0, -1], WINDOW_PART.opening);
  }
  const wide = half + stone + sill.wider;
  const { juts } = sill;
  quad([[-wide, -sill.tall, 0, juts], [wide, -sill.tall, 0, juts], [wide, 0, 0, juts], [-wide, 0, 0, juts]], [0, 0, -1], WINDOW_PART.stone);
  quad([[-wide, 0, 0, juts], [wide, 0, 0, juts], [wide, 0, 1, 0], [-wide, 0, 1, 0]], [0, 1, 0], WINDOW_PART.stone);
  quad([[-wide, -sill.tall, 0, juts], [-wide, -sill.tall, 1, 0], [wide, -sill.tall, 1, 0], [wide, -sill.tall, 0, juts]], [0, -1, 0], WINDOW_PART.stone);
  for (const side of [-1, 1]) quad([[side * wide, -sill.tall, 0, juts], [side * wide, 0, 0, juts], [side * wide, 0, 1, 0], [side * wide, -sill.tall, 1, 0]], [side, 0, 0], WINDOW_PART.stone);
  return Float32Array.from(floats);
}
