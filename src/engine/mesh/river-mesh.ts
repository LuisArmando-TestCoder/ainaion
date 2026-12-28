/** @central The water of the rivers as strips of triangles, cut into pieces so that only what is in view is drawn. A section lies level across the stream at every point of the net. At its spring the water ends in a half circle, as its bed does. Where a river leaps, several sheets fall one behind the other along arcs that land where the net says, a little clear of the rock, and each bulges toward the one who looks: together they are a body of water and no ribbon. Each corner knows how far across and how far along it lies, how fast the water runs there, how white and how deep it is, how many metres it has fallen, how far it has already run out where the river ends, and which sheet it belongs to. */
import { GRAVITY } from '../gravity/pull.ts';
import { add, cross, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { directionIn } from '../world/rivers/index.ts';
import type { RiverLand, RiverNet } from '../world/rivers/index.ts';

export const RIVER_MESH = { across: 10, over: 1.3, piece: 20, fallSteps: 14, clearOfRock: 0.7, gravity: GRAVITY, floats: 14, sheets: [{ ahead: 0, wide: 1.12 }, { ahead: 0.45, wide: 0.92 }, { ahead: 0.95, wide: 0.66 }], bulges: 0.3, spring: [1, 0.92, 0.75, 0.5, 0.25] } as const;

export interface RiverPiece {
  readonly middle: Vec3;
  readonly reach: number;
  readonly first: number;
  readonly count: number;
}

export interface RiverBody {
  readonly corners: Float32Array<ArrayBuffer>;
  readonly triangles: Uint32Array<ArrayBuffer>;
  readonly pieces: readonly RiverPiece[];
}

type Line = RiverNet['lines'][number];

interface Section {
  readonly at: Vec3;
  readonly along: Vec3;
  readonly half: number;
  readonly metres: number;
  readonly speed: number;
  readonly white: number;
  readonly deep: number;
  readonly fallen: number;
  readonly leaves: number;
  readonly bulge: number;
}

interface Strip {
  readonly sheet: number;
  readonly sections: readonly Section[];
}

const M = RIVER_MESH;

const isLeap = (from: Line[number], to: Line[number] | undefined): boolean => to !== undefined && from.level - to.level > 1;

const roundedSpring = (first: Section): readonly Section[] => M.spring.map((share): Section => {
  const narrows = Math.sqrt(1 - share ** 2) + 0.02;
  return { ...first, at: add(first.at, scale(first.along, -share * first.half)), metres: first.metres - share * first.half, half: first.half * narrows, deep: first.deep * narrows };
});

function sheetsOver(lip: Section, foot: Line[number], leapt: number, drop: number): readonly Strip[] {
  const up = normalize(lip.at);
  return M.sheets.map(({ ahead, wide }, sheet) => ({ sheet, sections: Array.from({ length: M.fallSteps + 1 }, (_, step): Section => {
    const share = step / M.fallSteps;
    const fallen = drop * share * share;
    const spreads = Math.min(1, share * 3);
    return { ...lip, at: add(lip.at, add(scale(lip.along, (leapt + ahead) * share), scale(up, -fallen))), half: lip.half * (1 + (wide * (1 + 0.18 * share) - 1) * spreads), metres: lip.metres + fallen, speed: Math.sqrt(2 * M.gravity * fallen) + lip.speed, white: 1, fallen: Math.max(fallen, 0.02), deep: foot.deep, bulge: M.bulges * lip.half * spreads };
  }) }));
}

function stripsOf(line: Line, onPlanet: (point: Line[number]) => Vec3): readonly Strip[] {
  const places = line.map(onPlanet);
  let metres = 0;
  const sections = line.map((point, index): Section => {
    const along = normalize(sub(places[Math.min(places.length - 1, index + 1)]!, places[Math.max(0, index - 1)]!));
    const up = normalize(places[index]!);
    const before = line[index - 1];
    if (before) metres += Math.hypot(point.at[0] - before.at[0], point.at[1] - before.at[1]) + (isLeap(before, point) ? before.level - point.level : 0);
    return { at: places[index]!, along: normalize(cross(cross(up, along), up)), half: point.half, metres, speed: point.speed, white: point.white, deep: point.deep, fallen: 0, leaves: point.leaves, bulge: 0 };
  });
  const lips = line.flatMap((point, index) => (isLeap(point, line[index + 1]) ? [index] : []));
  const starts = [0, ...lips.map((lip) => lip + 1)];
  const reaches = starts.map((start, reach): Strip => ({ sheet: 0, sections: [...roundedSpring(sections[start]!), ...sections.slice(start, (lips[reach] ?? line.length - 1) + 1)] }));
  const falls = lips.flatMap((lip) => {
    const [top, foot] = [line[lip]!, line[lip + 1]!];
    const leapt = Math.hypot(foot.at[0] - top.at[0], foot.at[1] - top.at[1]) + M.clearOfRock;
    return sheetsOver(sections[lip]!, foot, leapt, top.level - foot.level);
  });
  return [...reaches, ...falls];
}

export function riverBody({ country, netOf }: RiverLand, seed: number): RiverBody {
  const onPlanet = ({ at, level }: Line[number]): Vec3 => scale(directionIn(country, at), country.radius + level);
  const corners: number[] = [];
  const triangles: number[] = [];
  const pieces: RiverPiece[] = [];
  const wide = M.across + 1;
  netOf(seed).lines.flatMap((line) => stripsOf(line, onPlanet)).forEach(({ sheet, sections }) => {
    for (let start = 0; start < sections.length - 1; start += M.piece) {
      const held = sections.slice(start, start + M.piece + 1);
      const first = triangles.length;
      const base = corners.length / M.floats;
      held.forEach(({ at, along, half, metres, speed, white, deep, fallen, leaves, bulge }, row) => {
        const aside = cross(along, normalize(at));
        for (let column = 0; column < wide; column++) {
          const across = ((2 * column) / M.across - 1) * M.over;
          corners.push(...add(at, add(scale(aside, across * half), scale(along, bulge * (1 - across ** 2)))), across * half, ...along, metres, speed, white, fallen > 0 ? -fallen : deep, half, leaves, sheet);
          if (row === 0 || column === 0) continue;
          const corner = base + row * wide + column;
          triangles.push(corner - wide - 1, corner - wide, corner, corner - wide - 1, corner, corner - 1);
        }
      });
      const middle = scale(held.reduce<Vec3>((sum, { at }) => add(sum, at), [0, 0, 0]), 1 / held.length);
      pieces.push({ middle, reach: Math.max(...held.map(({ at, half }) => Math.hypot(...sub(at, middle)) + half * M.over)), first, count: triangles.length - first });
    }
  });
  return { corners: new Float32Array(corners), triangles: new Uint32Array(triangles), pieces };
}
