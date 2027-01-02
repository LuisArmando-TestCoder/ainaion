/** @central Where a garment holds on to its wearer: the edge of its opening lies round the neck like a collar, and everything else hangs from there. `COLLAR.rows` cells of each side of the opening are held, from the nape forward; what is left of it falls open in front. `lowest` is how high the collar may lie over the joint of the neck, at the nape and where it is let go; where the shoulders are higher, it lies on them. Each held point goes round the measured body as far as the cloth is long between two points, so it is neither stretched nor bunched, and lies on the skin with the thickness of the cloth between. The points are fixed to the bone of the neck and move with it. */
import { BODIES, type BodyName } from '../../body/bodies.ts';
import { type FleshRound, fleshMoved, metresFrom } from '../../body/flesh.ts';
import { FLESH_ROUNDS } from '../../body/flesh-rounds.ts';
import type { PatternPlace } from '../../mappings/cloth/index.ts';
import { add, distanceBetween, type Vec3 } from '../../math/vec3.ts';
import { PIECES, PONCHO, sizeFor } from './poncho.ts';

export const COLLAR = { cells: 4, lowest: { nape: 0.01, front: -0.06 }, round: 2.4, step: 0.02, feels: 0.002, farthest: 0.2 } as const;

const NAPE = PIECES.ridge + PONCHO.opening.behind;
const heldCells = Array.from({ length: COLLAR.cells }, (_, cell) => cell + 1);

const mirrored = <T>(at: (side: 1 | -1, cell: number) => T): readonly T[] => [at(1, 0), ...([1, -1] as const).flatMap((side) => heldCells.map((cell) => at(side, cell)))];

export const collarPlaces = (size: number): readonly PatternPlace[] => mirrored((side, cell) => ({ panel: side > 0 ? 0 : 1, across: side > 0 ? 0 : PIECES.wide * size, down: (NAPE - cell * PONCHO.cell) * size }));

const NECK = 'head';
const risesOver = (limbs: readonly FleshRound[], gap: number, along: (metres: number) => Vec3): Vec3 => {
  let metres = 0;
  while (metres < COLLAR.farthest && limbs.some((limb) => metresFrom(limb, along(metres)) < gap)) metres += COLLAR.feels;
  return along(metres);
};

function skinRound(body: BodyName, side: number, angle: number): Vec3 {
  const { rest } = BODIES[body];
  const gap = PONCHO.thick * sizeFor(BODIES[body]);
  const isNeck = ({ bone }: FleshRound): boolean => bone === NECK;
  const lowest = COLLAR.lowest.nape + (COLLAR.lowest.front - COLLAR.lowest.nape) * Math.min(1, angle / COLLAR.round);
  const beside = risesOver(FLESH_ROUNDS[body].filter(isNeck), gap, (out) => add(rest.neck, [side * Math.sin(angle) * out, 0, -Math.cos(angle) * out]));
  return risesOver(FLESH_ROUNDS[body].filter((limb) => !isNeck(limb)), gap, (up) => add(beside, [0, lowest + up, 0]));
}

function collarAround(body: BodyName): readonly FleshRound[] {
  const apart = PONCHO.cell * sizeFor(BODIES[body]);
  const along = (side: 1 | -1): readonly Vec3[] => {
    const held = [skinRound(body, side, 0)];
    for (let angle = 0; held.length <= COLLAR.cells && angle < Math.PI; angle += COLLAR.step) {
      const next = skinRound(body, side, angle);
      if (distanceBetween(next, held.at(-1)!) >= apart) held.push(next);
    }
    return held;
  };
  const sides = { 1: along(1), [-1]: along(-1) } as Readonly<Record<1 | -1, readonly Vec3[]>>;
  return mirrored((side, cell) => {
    const at = sides[side][Math.min(cell, sides[side].length - 1)]!;
    return { bone: 'neck', from: at, to: at, radiusFrom: 0, radiusTo: 0 };
  });
}

const COLLARS = { female: collarAround('female'), male: collarAround('male') } as const satisfies Record<BodyName, readonly FleshRound[]>;

export const collarOn = (body: BodyName, bones: Float32Array): readonly Vec3[] => fleshMoved(COLLARS[body], bones).map(({ from }) => from);
