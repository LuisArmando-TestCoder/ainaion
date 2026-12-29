/** @central Every water that runs, and the lakes it rests in, as strips of triangles, cut into pieces so that only what is in view is drawn. A `WaterStage` says how a place of the net becomes a point and which way is up there, so the open land and the caves share one body. A section lies level across the stream; between two points of the net the sections follow a smooth curve, `finer` times as many as the net has, so no bend shows a corner. At its spring the water ends in a half circle, as its bed does. Where a river leaps, several sheets fall one behind the other along arcs that land where the net says, a little clear of the rock, and each bulges toward the one who looks: together they are a body of water and no ribbon. Water that drips from a roof is such a fall too, thin and with one sheet. Each corner knows how far across and how far along it lies, how fast the water runs there, how white and how deep it is, how many metres it has fallen, how far it has already run out where the river ends, and which sheet it belongs to. A lake is a net of squares whose corners know how far the shore is instead, and it carries the sheet STILL_SHEET. */
import { GRAVITY } from '../gravity/pull.ts';
import { add, cross, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { boxRound, directionIn } from '../world/rivers/index.ts';
import type { RiverLand, RiverNet, StillWater, Trickle } from '../world/rivers/index.ts';

export const RIVER_MESH = {
  wellsOver: 8,
  across: 10, over: 1.3, piece: 40, finer: 2, fallSteps: 14, clearOfRock: 0.7, gravity: GRAVITY, floats: 14,
  sheets: [{ ahead: 0, wide: 1.12 }, { ahead: 0.45, wide: 0.92 }, { ahead: 0.95, wide: 0.66 }],
  bulges: 0.3, spring: [1, 0.92, 0.75, 0.5, 0.25],
  still: { square: 2, over: 3, tile: 24 },
  trickle: { half: 0.22, speed: 0.4, splashes: 0.5 },
} as const;

export const STILL_SHEET = -1;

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

export interface WaterStage {
  readonly place: (x: number, level: number, z: number) => Vec3;
  readonly upAt: (at: Vec3) => Vec3;
}

export const LEVEL_STAGE: WaterStage = { place: (x, level, z) => [x, level, z], upAt: () => [0, 1, 0] };

export interface StillShown extends StillWater {
  readonly box: { readonly min: readonly [x: number, z: number]; readonly max: readonly [x: number, z: number] };
}

export interface Waters {
  readonly lines: RiverNet['lines'];
  readonly trickles?: readonly Trickle[];
  readonly stills?: readonly StillShown[];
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

type Sheet = (typeof M.sheets)[number];

function sheetsOver(lip: Section, up: Vec3, deep: number, leapt: number, drop: number, sheets: readonly Sheet[] = M.sheets): readonly Strip[] {
  return sheets.map(({ ahead, wide }, sheet) => ({ sheet, sections: Array.from({ length: M.fallSteps + 1 }, (_, step): Section => {
    const share = step / M.fallSteps;
    const fallen = drop * share * share;
    const spreads = Math.min(1, share * 3);
    return { ...lip, at: add(lip.at, add(scale(lip.along, (leapt + ahead) * share), scale(up, -fallen))), half: lip.half * (1 + (wide * (1 + 0.18 * share) - 1) * spreads), metres: lip.metres + fallen, speed: Math.sqrt(2 * M.gravity * fallen) + lip.speed, white: 1, fallen: Math.max(fallen, 0.02), deep, bulge: M.bulges * lip.half * spreads };
  }) }));
}

const through = (before: number, from: number, to: number, after: number, share: number): number =>
  from + 0.5 * share * (to - before + share * (2 * before - 5 * from + 4 * to - after + share * (3 * (from - to) + after - before)));

function curved(line: Line): Line {
  return line.flatMap((from, index) => {
    const to = line[index + 1];
    if (!to || isLeap(from, to)) return [from];
    const [last, next] = [line[index - 1], line[index + 2]];
    const before = last && !isLeap(last, from) ? last : from;
    const after = next && !isLeap(to, next) ? next : to;
    const between = Array.from({ length: M.finer - 1 }, (_, step): Line[number] => {
      const share = (step + 1) / M.finer;
      const mixed = (of: (point: Line[number]) => number): number => of(from) + (of(to) - of(from)) * share;
      const bent = (axis: 0 | 1): number => through(before.at[axis], from.at[axis], to.at[axis], after.at[axis], share);
      return { at: [bent(0), bent(1)], level: mixed(({ level }) => level), half: mixed(({ half }) => half), deep: mixed(({ deep }) => deep), speed: mixed(({ speed }) => speed), white: mixed(({ white }) => white), leaves: mixed(({ leaves }) => leaves), carved: from.carved };
    });
    return [from, ...between];
  });
}

function stripsOf(net: Line, { place, upAt }: WaterStage): readonly Strip[] {
  const line = curved(net);
  const places = line.map(({ at: [x, z], level }) => place(x, level, z));
  let metres = 0;
  const sections = line.map((point, index): Section => {
    const along = normalize(sub(places[Math.min(places.length - 1, index + 1)]!, places[Math.max(0, index - 1)]!));
    const up = upAt(places[index]!);
    const before = line[index - 1];
    if (before) metres += Math.hypot(point.at[0] - before.at[0], point.at[1] - before.at[1]) + (isLeap(before, point) ? before.level - point.level : 0);
    return { at: places[index]!, along: normalize(cross(cross(up, along), up)), half: point.half, metres, speed: point.speed, white: point.white, deep: point.deep, fallen: 0, leaves: Math.max(point.leaves, 1 - metres / (RIVER_MESH.wellsOver * line[0]!.half)), bulge: 0 };
  });
  const lips = line.flatMap((point, index) => (isLeap(point, line[index + 1]) ? [index] : []));
  const starts = [0, ...lips.map((lip) => lip + 1)];
  const reaches = starts.map((start, reach): Strip => ({ sheet: 0, sections: [...roundedSpring(sections[start]!), ...sections.slice(start, (lips[reach] ?? line.length - 1) + 1)] }));
  const falls = lips.flatMap((lip) => {
    const [top, foot] = [line[lip]!, line[lip + 1]!];
    const leapt = Math.hypot(foot.at[0] - top.at[0], foot.at[1] - top.at[1]) + M.clearOfRock;
    return sheetsOver(sections[lip]!, upAt(places[lip]!), foot.deep, leapt, top.level - foot.level);
  });
  return [...reaches, ...falls];
}

function trickled({ lip, foot }: Trickle, { place, upAt }: WaterStage): readonly Strip[] {
  const [at, down] = [place(...lip), place(...foot)];
  const up = upAt(at);
  const run = sub(down, at);
  const level = sub(run, scale(up, run[0] * up[0] + run[1] * up[1] + run[2] * up[2]));
  const leapt = length(level);
  const along = leapt > 0.05 ? scale(level, 1 / leapt) : normalize(cross(up, Math.abs(up[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]));
  const { half, speed, splashes } = M.trickle;
  const top: Section = { at, along, half, metres: 0, speed, white: 1, deep: splashes, fallen: 0.02, leaves: 0, bulge: 0 };
  const across: Section = { ...top, along: normalize(cross(up, along)) };
  const drop = lip[1] - foot[1];
  return [top, across].flatMap((one) => sheetsOver(one, up, splashes, one === top ? leapt : 0, drop, [{ ahead: 0, wide: 1.12 }]));
}

interface Writing {
  readonly corners: number[];
  readonly triangles: number[];
  readonly pieces: RiverPiece[];
}

function writeStrip({ sheet, sections }: Strip, { upAt }: WaterStage, { corners, triangles, pieces }: Writing): void {
  const wide = M.across + 1;
  for (let start = 0; start < sections.length - 1; start += M.piece) {
    const held = sections.slice(start, start + M.piece + 1);
    const first = triangles.length;
    const base = corners.length / M.floats;
    held.forEach(({ at, along, half, metres, speed, white, deep, fallen, leaves, bulge }, row) => {
      const aside = cross(along, upAt(at));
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
}

function writeStill({ level, deep, shelves, speed, past, box: { min, max } }: StillShown, { place }: WaterStage, { corners, triangles, pieces }: Writing): void {
  const { square, over, tile } = M.still;
  for (let west = min[0]; west < max[0]; west += tile) for (let south = min[1]; south < max[1]; south += tile) {
    const placed = new Map<string, number>();
    const first = triangles.length;
    const cornerAt = (x: number, z: number): number => {
      const key = `${x},${z}`;
      const known = placed.get(key);
      if (known !== undefined) return known;
      const corner = corners.length / M.floats;
      const across = Math.max(0, shelves + past(x, z));
      const at = place(x, level, z);
      const ahead = normalize(sub(place(x, level, z + square), at));
      corners.push(...at, across, ...ahead, z, speed, x, deep, shelves, 0, STILL_SHEET);
      placed.set(key, corner);
      return corner;
    };
    for (let x = west; x < west + tile; x += square) for (let z = south; z < south + tile; z += square) {
      if (past(x + square / 2, z + square / 2) > over) continue;
      const [a, b, c, d] = [cornerAt(x, z), cornerAt(x + square, z), cornerAt(x, z + square), cornerAt(x + square, z + square)];
      triangles.push(a, b, c, c, b, d);
    }
    if (triangles.length > first) pieces.push({ middle: place(west + tile / 2, level, south + tile / 2), reach: tile * Math.SQRT1_2, first, count: triangles.length - first });
  }
}

export function waterBody({ lines, trickles = [], stills = [] }: Waters, stage: WaterStage): RiverBody {
  const writing: Writing = { corners: [], triangles: [], pieces: [] };
  [...lines.flatMap((line) => stripsOf(line, stage)), ...trickles.flatMap((trickle) => trickled(trickle, stage))].forEach((strip) => writeStrip(strip, stage, writing));
  stills.forEach((still) => writeStill(still, stage, writing));
  return { corners: new Float32Array(writing.corners), triangles: new Uint32Array(writing.triangles), pieces: writing.pieces };
}

export const riverBody = ({ country, netOf, lakesOf, riverAt }: RiverLand, seed: number): RiverBody => waterBody({
  lines: netOf(seed).lines,
  stills: lakesOf(seed).map((lake): StillShown => {
    const [{ deep, speed }] = lake.line as readonly [Line[number]];
    const shelves = Math.min(...lake.line.map(({ half }) => half));
    return { level: lake.level, deep, shelves, slope: 0, speed, past: (x, z) => riverAt(directionIn(country, [x, z]), seed)?.toBank ?? Infinity, box: boxRound(lake, M.still.over) };
  }),
}, { place: (x, level, z) => scale(directionIn(country, [x, z]), country.radius + level), upAt: normalize });
