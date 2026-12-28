/** @central The stones of the small temple in the far caves, cut with crisp edges and joined to the skin of the roots, so the temple is drawn, lit and stood upon like the rock it stands on. Every part is a pile of square or round rings: a step, a column, a roof and the finial differ only in their rings. */
import { cross, normalize, sub, type Vec3 } from '../../math/vec3.ts';
import { FAR_TEMPLE } from '../../world/roots/far-temple.ts';
import type { RootSolid } from './root-mesh.ts';

export const TEMPLE_STONES = { roofRings: 7, roofSides: 6, sags: 1.75 } as const;

type Ring = readonly Vec3[];
const T = FAR_TEMPLE;

const square = (half: number, y: number, middle: readonly [number, number] = [0, 0]): Ring => [[half, half], [-half, half], [-half, -half], [half, -half]].map(([x, z]): Vec3 => [middle[0] + x!, y, middle[1] + z!]);
const round = (girth: number, y: number, sides: number, [x, z]: readonly [number, number] = [0, 0]): Ring => Array.from({ length: sides }, (_, side): Vec3 => [x + Math.cos((side / sides) * 2 * Math.PI) * girth, y, z + Math.sin((side / sides) * 2 * Math.PI) * girth]);

function eavesAt(half: number, y: number, turnsUp: number): Ring {
  const { roofSides } = TEMPLE_STONES;
  const corners = square(1, 0);
  return corners.flatMap(([x, , z], corner) => {
    const [tox, , toz] = corners[(corner + 1) % 4]!;
    return Array.from({ length: roofSides }, (_, step): Vec3 => {
      const share = step / roofSides;
      return [(x + (tox - x) * share) * half, y + turnsUp * Math.abs(2 * share - 1) ** 3, (z + (toz - z) * share) * half];
    });
  });
}

const roofOf = ({ from, tall, eaves, top, turnsUp }: (typeof T.roofs)[number]): readonly Ring[] => {
  const { roofRings, sags } = TEMPLE_STONES;
  const shell = Array.from({ length: roofRings + 1 }, (_, ring) => {
    const share = ring / roofRings;
    return eavesAt(eaves + (top - eaves) * share, from + 0.16 + tall * share ** sags, turnsUp * (1 - share) ** 3);
  });
  return [eavesAt(eaves * 0.55, from, 0), eavesAt(eaves, from, turnsUp), ...shell];
};

const block = (half: number, from: number, to: number, middle?: readonly [number, number]): readonly Ring[] => [square(half, from, middle), square(half, to, middle)];

const COLUMNS: readonly (readonly [number, number])[] = [-1, 1].flatMap((sign) => {
  const { row, inner } = T.columns;
  return [-row, -inner, inner, row].flatMap((along): (readonly [number, number])[] => (Math.abs(along) === row ? [[along, sign * row]] : [[along, sign * row], [sign * row, along]]));
});

function columnOf(middle: readonly [number, number]): readonly (readonly Ring[])[] {
  const { girth, tall, sides, block: { half, tall: high } } = T.columns;
  return [block(half, 0, high, middle), [round(girth * 1.12, high, sides, middle), round(girth, high + 0.5, sides, middle), round(girth * 0.92, tall - high, sides, middle)], block(half, tall - high, tall, middle)];
}

function beams(): readonly (readonly Ring[])[] {
  const { half, tall } = T.beam;
  return [block(half, T.columns.tall, T.columns.tall + tall)];
}

const piles = (): readonly (readonly Ring[])[] => [
  ...T.steps.map(({ half, top }) => block(half, -T.sunk, top)),
  ...COLUMNS.flatMap(columnOf),
  ...beams(),
  ...T.roofs.map(roofOf),
  block(T.drum.half, T.drum.from, T.drum.to),
  T.finial.map(([girth, y]) => round(girth, y, T.columns.sides)),
  block(T.altar.half, 0, T.altar.tall),
  block(T.altar.plate.half, T.altar.tall, T.altar.tall + T.altar.plate.tall),
];

export function templeStones(): RootSolid {
  const [corners, normals, triangles]: [number[], number[], number[]] = [[], [], []];
  const [ahead, aside] = T.looks;
  const placed = ([x, y, z]: Vec3): Vec3 => [T.at[0] + x * aside + z * ahead, T.floor + y, T.at[1] - x * ahead + z * aside];
  const facet = (points: readonly Vec3[], outOf: Vec3): void => {
    const spots = points.map(placed);
    const flat = normalize(cross(sub(spots[1]!, spots[0]!), sub(spots.at(-1)!, spots[0]!)));
    const away = sub(spots[0]!, placed(outOf));
    const isOut = flat[0] * away[0] + flat[1] * away[1] + flat[2] * away[2] >= 0;
    const first = corners.length / 3;
    for (const spot of spots) {
      corners.push(...spot);
      normals.push(...flat.map((part) => (isOut ? part : -part)));
    }
    for (let next = 1; next < spots.length - 1; next++) triangles.push(...(isOut ? [first, first + next, first + next + 1] : [first, first + next + 1, first + next]));
  };
  const middleOf = (points: readonly Vec3[]): Vec3 => [0, 1, 2].map((axis) => points.reduce((sum, point) => sum + point[axis]!, 0) / points.length) as unknown as Vec3;
  for (const rings of piles()) {
    const heart = middleOf(rings.flat());
    rings.slice(1).forEach((over, index) => {
      const under = rings[index]!;
      under.forEach((point, side) => {
        const next = (side + 1) % under.length;
        const inside = middleOf([...under, ...over]);
        facet([point, under[next]!, over[next]!, over[side]!], inside);
      });
    });
    facet(rings.at(-1)!, heart);
    facet(rings[0]!, heart);
  }
  return { corners: Float32Array.from(corners), normals: Float32Array.from(normals), triangles: Uint32Array.from(triangles) };
}
