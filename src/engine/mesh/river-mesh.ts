/** @central The water of the rivers as strips of triangles, cut into pieces so that only what is in view is drawn. A section lies level across the stream at every point of the net. Where a river leaps, sections fall along an arc that lands where the net says, a little clear of the rock. Each corner knows how far across and how far along it lies, how fast the water runs there, how white and how deep it is, how many metres it has fallen, and how far it has already run out where the river ends. */
import { add, cross, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { directionIn } from '../world/rivers/index.ts';
import type { RiverLand, RiverNet } from '../world/rivers/index.ts';

export const RIVER_MESH = { across: 6, over: 1.16, piece: 20, fallSteps: 9, clearOfRock: 0.7, gravity: 9.8, floats: 13 } as const;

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
}

const M = RIVER_MESH;

function sectionsOf(line: Line, onPlanet: (point: Line[number]) => Vec3): readonly Section[] {
  const places = line.map(onPlanet);
  let metres = 0;
  return line.flatMap((point, index): readonly Section[] => {
    const [before, next] = [line[index - 1], line[index + 1]];
    const along = normalize(sub(places[Math.min(places.length - 1, index + 1)]!, places[Math.max(0, index - 1)]!));
    const isLip = next !== undefined && point.level - next.level > 1;
    const isFoot = before !== undefined && before.level - point.level > 1;
    const up = normalize(places[index]!);
    const level = normalize(cross(cross(up, along), up));
    if (index > 0) metres += Math.hypot(point.at[0] - before!.at[0], point.at[1] - before!.at[1]);
    const here: Section = { at: places[index]!, along: level, half: point.half, metres, speed: point.speed, white: point.white, deep: point.deep, fallen: 0, leaves: point.leaves };
    if (isFoot) return [];
    if (!isLip) return [here];
    const drop = point.level - next.level;
    const leap = Math.hypot(next.at[0] - point.at[0], next.at[1] - point.at[1]) + M.clearOfRock;
    const falling = Array.from({ length: M.fallSteps }, (_, step): Section => {
      const share = (step + 1) / M.fallSteps;
      const fallen = drop * share * share;
      return { ...here, at: add(here.at, add(scale(level, leap * share), scale(up, -fallen))), half: point.half * (1 + 0.18 * share), metres: metres + fallen, speed: Math.sqrt(2 * M.gravity * fallen) + point.speed, white: 1, fallen: Math.max(fallen, 0.02) };
    });
    const foot = falling.at(-1)!;
    metres = foot.metres;
    return [here, ...falling, { ...foot, fallen: 0, half: next.half, deep: next.deep, speed: next.speed }];
  });
}

export function riverBody({ country, netOf }: RiverLand, seed: number): RiverBody {
  const onPlanet = ({ at, level }: Line[number]): Vec3 => scale(directionIn(country, at), country.radius + level);
  const corners: number[] = [];
  const triangles: number[] = [];
  const pieces: RiverPiece[] = [];
  const wide = M.across + 1;
  netOf(seed).lines.forEach((line) => {
    const sections = sectionsOf(line, onPlanet);
    for (let start = 0; start < sections.length - 1; start += M.piece) {
      const held = sections.slice(start, start + M.piece + 1);
      const first = triangles.length;
      const base = corners.length / M.floats;
      held.forEach(({ at, along, half, metres, speed, white, deep, fallen, leaves }, row) => {
        const aside = cross(along, normalize(at));
        for (let column = 0; column < wide; column++) {
          const across = ((2 * column) / M.across - 1) * M.over;
          corners.push(...add(at, scale(aside, across * half)), across * half, ...along, metres, speed, white, fallen > 0 ? -fallen : deep, half, leaves);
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
