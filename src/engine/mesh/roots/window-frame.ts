/** @central The dressed stone round a window of the rift: wedges over an arch and blocks down both sides, cut as the stones of any other gate (mappings/geometry/coursed.ts and raised.ts), with a sill that is hollowed where arms have leaned. Each stone stands out and leans by its own chance, and its edges are broken off. A bed of mortar lies under them; from `afar` that bed is the whole frame, as no edge of a stone would fill a pixel. A corner is x and y round the sill in metres of a window of size one, how far back it is rooted in the wall and how far it juts out of it, then its normal and its WINDOW_PART. */
import { archStones, type Flat, jambStones, type LaidStone, raisedFaces } from '../../mappings/geometry/index.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { WINDOW_SHAPE } from '../../world/roots/window-shape.ts';

export const WINDOW_FRAME = { arch: 14, courses: 3, blocks: 7, floats: 8, joint: 0.008, worn: 0.018, toothed: 0.025, stands: [0.01, 0.034], leans: 0.05, hollow: { steps: { near: 6, afar: 1 }, by: 0.014 }, seed: 733, near: 24 } as const;
export const WINDOW_PART = { stone: 0, opening: 1 } as const;

export type FrameFineness = 'near' | 'afar';
type Corner = readonly [x: number, y: number, rooted: number, juts: number];
type Facing = readonly [x: number, y: number, z: number];

const { half, tall, stone, sill } = WINDOW_SHAPE;
const { arch, courses, blocks, joint, worn, toothed, stands, leans, hollow, seed } = WINDOW_FRAME;
const SPRING = tall - half;
const OPENING = { half, floor: 0, spring: SPRING, rise: half } as const;
const OUT: Vec3 = [0, 0, -1];

const archOf = (wide: number): readonly Flat[] => {
  const round = Array.from({ length: arch + 1 }, (_, step): Flat => {
    const turn = (Math.PI * step) / arch;
    return [wide * Math.cos(turn), SPRING + wide * Math.sin(turn)];
  });
  return [[wide, 0], ...round, [-wide, 0]];
};

const onCircle = ([ax, ay]: Flat, [bx, by]: Flat): Flat => {
  const [x, y] = [(ax + bx) / 2, (ay + by) / 2 - SPRING];
  const grows = Math.hypot(ax, ay - SPRING) / Math.hypot(x, y);
  return [x * grows, SPRING + y * grows];
};

const curved = ({ outline: [innerFrom, outerFrom, outerTo, innerTo], own }: LaidStone): LaidStone => ({
  own,
  outline: [onCircle(innerFrom!, innerTo!), innerFrom!, outerFrom!, onCircle(outerFrom!, outerTo!), outerTo!, innerTo!],
});

const STONES: readonly LaidStone[] = [
  ...archStones(OPENING, { count: blocks, deep: stone, key: 1.16, joint, seed }).map(curved),
  ...jambStones(OPENING, { tall: SPRING / courses, wide: [stone, stone + toothed], joint, seed }),
];

export function windowFrame(fineness: FrameFineness = 'near'): Float32Array<ArrayBuffer> {
  const floats: number[] = [];
  const quad = (corners: readonly [Corner, Corner, Corner, Corner], facing: Facing, part: number): void => {
    for (const which of [0, 1, 2, 0, 2, 3] as const) floats.push(...corners[which], ...facing, part);
  };
  const [inner, outer] = [archOf(half), archOf(half + stone)];
  for (let at = 0; at < inner.length - 1; at++) {
    const [a, b, c, d] = [inner[at]!, outer[at]!, outer[at + 1]!, inner[at + 1]!];
    const long = Math.hypot(c[0] - b[0], c[1] - b[1]);
    quad([[...a, 0, 0], [...b, 0, 0], [...c, 0, 0], [...d, 0, 0]], OUT, WINDOW_PART.stone);
    quad([[...b, 0, 0], [...b, 1, 0], [...c, 1, 0], [...c, 0, 0]], [(c[1] - b[1]) / long, (b[0] - c[0]) / long, 0], WINDOW_PART.stone);
  }
  for (let at = 0; at < inner.length / 2 - 1; at++) {
    const mirrored = inner.length - 1 - at;
    quad([[...inner[at]!, 0, 0], [...inner[at + 1]!, 0, 0], [...inner[mirrored - 1]!, 0, 0], [...inner[mirrored]!, 0, 0]], OUT, WINDOW_PART.opening);
  }
  if (fineness === 'near') {
    for (const { outline, own } of STONES) {
      const piece = { outline: outline.map(([x, y]): Vec3 => [x, y, 0]), out: OUT, rise: stands[0] + (stands[1] - stands[0]) * own[0], bevel: worn, tilts: [leans * (own[1] - 0.5), leans * (own[2] - 0.5), 0] as const };
      raisedFaces(piece, (corners) => {
        for (let at = 1; at + 1 < corners.length; at++) for (const { at: [x, y, z], normal } of [corners[0]!, corners[at]!, corners[at + 1]!]) floats.push(x, y, 0, -z, ...normal, WINDOW_PART.stone);
      }, 'sloped');
    }
  }
  const wide = half + stone + sill.wider;
  const { juts } = sill;
  const leaned = Array.from({ length: hollow.steps[fineness] + 1 }, (_, step): Flat => {
    const x = wide * ((2 * step) / hollow.steps[fineness] - 1);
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
