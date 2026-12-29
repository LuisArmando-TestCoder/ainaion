/** @central Every water that runs, and the lakes it rests in, as strips of triangles, cut into pieces so that only what is in view is drawn. A `WaterStage` says how a place of the net becomes a point and which way is up there, so the open land and the caves share one body. A section lies level across the stream; between two points of the net the sections follow a smooth curve, `finer` times as many as the net has, so no bend shows a corner. At its spring the water ends in a half circle, as its bed does. Where a river leaps, several sheets fall one behind the other along arcs that land where the net says, a little clear of the rock, and each bulges toward the one who looks: together they are a body of water and no ribbon. On steep rock (`hops`) it slides over the ledges of the ground instead, in lanes that lie one before the other. Water that drips from a roof is a thread with the sheet THREAD_SHEET, turned toward whoever looks. Each corner knows how far across and how far along it lies, how fast the water runs there, how white and how deep it is, how many metres it has fallen, how far it has already run out where the river ends or how well another river covers it already, and which sheet it belongs to. A lake is a net of squares whose corners know how far the shore is instead, and it carries the sheet STILL_SHEET. */
import { GRAVITY } from '../gravity/pull.ts';
import { add, cross, length, normalize, scale, sub, type Vec3, distanceBetween } from '../math/vec3.ts';
import { boxRound, coveredBy, directionIn, type Joint, jointsOf, keyOf, type Ledge, ledgesOf, type OtherWater } from '../world/rivers/index.ts';
import { WATERFALL_LOOK } from '../techniques/falling-water.wgsl.ts';
import type { RiverLand, RiverNet, StillWater, Trickle } from '../world/rivers/index.ts';

export const RIVER_MESH = {
  wellsOver: 8,
  behindFall: 1.1,
  across: 12, over: 1.3, piece: 40, finer: 2, meetsBeside: 10, finestFrom: 0.15, finest: 6, fallSteps: 14, clearOfRock: 0.7, gravity: GRAVITY, floats: 14,
  sheets: [{ ahead: 0, wide: 1.12 }, { ahead: 0.45, wide: 0.92 }, { ahead: 0.95, wide: 0.66 }],
  brink: { bows: 0.18, tears: [0.13, 0.08], waves: [3.1, 7.3], notches: 0.1, before: 0.4 },
  bulges: 0.3, sprays: 0.013, spring: [1, 0.92, 0.75, 0.5, 0.25],
  still: { square: 2, over: 3, tile: 24, under: 0.015 },
  cascade: { rows: 4, sinks: 0.45, sways: { by: 0.06, perMetre: 0.23 }, lifts: 0.7, softens: 0.09, weighs: [0.12, 0.23, 0.3, 0.23, 0.12], bulges: 0.12, whiteFrom: 1.4, whitens: 1.5, lanes: [{ aside: 0, wide: 1.05, over: 0 }, { aside: -0.4, wide: 0.66, over: 0.22 }, { aside: 0.36, wide: 0.7, over: 0.4 }] },
  trickle: { half: 0.09, speed: 0.4, splashes: 0.5 },
} as const;

export const STILL_SHEET = -1;
export const THREAD_SHEET = -2;

export interface RiverPiece {
  readonly middle: Vec3;
  readonly reach: number;
  readonly first: number;
  readonly count: number;
  readonly isStill?: boolean;
  readonly isFalling?: boolean;
}

export const farthestFirst = <Piece extends RiverPiece>(pieces: readonly Piece[], eye: Vec3): readonly Piece[] => {
  const away = ({ middle, isStill }: Piece): number => (isStill ? Infinity : distanceBetween(middle, eye));
  return [...pieces].sort((one, other) => (one.isStill && other.isStill ? 0 : away(other) - away(one)));
};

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
  readonly hops?: number;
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
  readonly brinks: number;
  readonly own: number;
}

interface Strip {
  readonly sheet: number;
  readonly under?: readonly OtherWater[] | undefined;
  readonly sections: readonly Section[];
}

const M = RIVER_MESH;

const isLeap = (from: Line[number], to: Line[number] | undefined): boolean => to !== undefined && from.level - to.level > 1;

const brinkAt = ({ brinks, half, own }: Section, across: number): { readonly ahead: number; readonly down: number } => {
  const { bows, tears, waves, notches } = M.brink;
  const torn = tears.reduce((sum, by, turn) => sum + by * Math.sin(across * waves[turn]! + own * (turn + 1)), 0);
  return { ahead: brinks * half * (bows * (1 - across ** 2) + torn), down: brinks * half * notches * (1 + Math.sin(across * 4.3 + own * 1.7)) };
};

const roundedHead = (first: Section, longest: number): readonly Section[] => M.spring.map((share): Section => {
  const narrows = Math.sqrt(1 - share ** 2) + 0.02;
  return { ...first, leaves: Math.max(first.leaves, share), at: add(first.at, scale(first.along, -share * Math.min(first.half, longest))), metres: first.metres - share * Math.min(first.half, longest), half: first.half * narrows, deep: first.deep * narrows };
});

interface Sheet {
  readonly ahead: number;
  readonly wide: number;
}

function sheetsOver(lip: Section, up: Vec3, deep: number, leapt: number, drop: number, sheets: readonly Sheet[] = M.sheets): readonly Strip[] {
  return sheets.map(({ ahead, wide }, sheet) => ({ sheet, sections: Array.from({ length: M.fallSteps + 1 }, (_, step): Section => {
    const share = step / M.fallSteps;
    const fallen = drop * share * share;
    const spreads = Math.min(1, share * 3);
    return { ...lip, at: add(lip.at, add(scale(lip.along, (leapt + ahead) * share), scale(up, -fallen))), half: lip.half * (1 + (wide * (1 + 0.18 * share + M.sprays * Math.max(0, fallen - 20)) - 1) * spreads), metres: lip.metres + fallen, brinks: lip.brinks * (1 - share) ** 2, speed: Math.sqrt(2 * M.gravity * fallen) + lip.speed, white: 1, fallen: Math.max(fallen, 0.02), deep, bulge: M.bulges * lip.half * spreads };
  }) }));
}

function slidingDown(ledges: readonly Ledge[]): (gone: number) => number {
  const { lifts, softens } = M.cascade;
  const downAt = (gone: number): number => {
    const next = Math.max(1, ledges.findIndex(({ out }) => out >= gone));
    const [from, to] = [ledges[next - 1]!, ledges[next]!];
    const share = (gone - from.out) / Math.max(to.out - from.out, 1e-6);
    return from.down + (to.down - from.down) * share * (1 - lifts + lifts * share);
  };
  return (gone) => {
    const reach = Math.min(gone, 1 - gone, softens);
    return M.cascade.weighs.reduce((sum, weight, index) => sum + weight * downAt(gone + reach * (index / 2 - 1)), 0);
  };
}

function cascadeOver(lip: Section, foot: Vec3, up: Vec3, ledgesFor: (drop: number) => readonly Ledge[]): readonly Strip[] {
  const { rows, sinks, sways, bulges, whiteFrom, whitens, lanes } = M.cascade;
  const run = sub(foot, lip.at);
  const drop = -(run[0] * up[0] + run[1] * up[1] + run[2] * up[2]);
  const ahead = add(run, scale(up, drop));
  const aside = cross(lip.along, up);
  const ledges = ledgesFor(drop);
  const downAt = slidingDown(ledges);
  const count = Math.max(M.fallSteps, (ledges.length - 1) * rows);
  return lanes.map(({ aside: off, wide, over }, lane): Strip => ({ sheet: lane, sections: Array.from({ length: count + 1 }, (_, row): Section => {
    const gone = row / count;
    const fallen = drop * downAt(gone);
    const settles = Math.sin(Math.PI * gone);
    const swayed = off + sways.by * Math.sin(fallen * sways.perMetre + lane * 2.6 + lip.metres);
    const at = add(lip.at, add(add(scale(ahead, gone), scale(lip.along, over * settles)), add(scale(up, over * settles - fallen - sinks * lip.deep * settles), scale(aside, swayed * lip.half * settles))));
    return { ...lip, at, half: lip.half * (1 + (wide - 1) * Math.min(1, gone * 6)), metres: lip.metres + fallen, brinks: lip.brinks * (1 - gone) ** 3, white: 1, fallen: whiteFrom + fallen * whitens, bulge: bulges * lip.half * settles };
  }) }));
}

const through = (before: number, from: number, to: number, after: number, share: number): number =>
  from + 0.5 * share * (to - before + share * (2 * before - 5 * from + 4 * to - after + share * (3 * (from - to) + after - before)));

const easesAt = (before: number, at: number, after: number): number => {
  const [falls, goesOn] = [before - at, at - after];
  return falls > 0 && goesOn > 0 ? (2 * falls * goesOn) / (falls + goesOn) : 0;
};

const levelBetween = (before: number, from: number, to: number, after: number, share: number): number => {
  const [leaves, arrives] = [easesAt(before, from, to), easesAt(from, to, after)];
  const eased = share * share * (3 - 2 * share);
  return from + (to - from) * eased - share * (1 - share) * ((1 - share) * leaves - share * arrives);
};

function curved(line: Line): Line {
  return line.flatMap((from, index) => {
    const to = line[index + 1];
    if (!to || isLeap(from, to)) return [from];
    const [last, next] = [line[index - 1], line[index + 2]];
    const before = last && !isLeap(last, from) ? last : from;
    const after = next && !isLeap(to, next) ? next : to;
    const pieces = from.level - to.level > M.finestFrom || to.leaves > 0 ? M.finest : M.finer;
    const between = Array.from({ length: pieces - 1 }, (_, step): Line[number] => {
      const share = (step + 1) / pieces;
      const mixed = (of: (point: Line[number]) => number): number => of(from) + (of(to) - of(from)) * share;
      const bent = (axis: 0 | 1): number => through(before.at[axis], from.at[axis], to.at[axis], after.at[axis], share);
      return { at: [bent(0), bent(1)], level: levelBetween(before.level, from.level, to.level, after.level, share), half: mixed(({ half }) => half), deep: mixed(({ deep }) => deep), speed: mixed(({ speed }) => speed), white: mixed(({ white }) => white), leaves: mixed(({ leaves }) => leaves), carved: from.carved };
    });
    return [from, ...between];
  });
}

function stripsOf(net: Line, { place, upAt }: WaterStage, hops: number, under: readonly OtherWater[] | undefined): readonly Strip[] {
  const line = curved(net);
  const places = line.map(({ at: [x, z], level }) => place(x, level, z));
  let metres = 0;
  const sections = line.map((point, index): Section => {
    const along = normalize(sub(places[Math.min(places.length - 1, index + 1)]!, places[Math.max(0, index - 1)]!));
    const up = upAt(places[index]!);
    const before = line[index - 1];
    if (before) metres += Math.hypot(point.at[0] - before.at[0], point.at[1] - before.at[1]) + (isLeap(before, point) ? before.level - point.level : 0);
    return { at: places[index]!, along: normalize(cross(cross(up, along), up)), half: point.half, metres, speed: point.speed, white: point.white, deep: point.deep, fallen: 0, leaves: Math.max(under ? 0 : point.leaves, line[0]!.white > 0.5 ? 0 : 1 - metres / (RIVER_MESH.wellsOver * line[0]!.half)), bulge: 0, own: keyOf(point.at), brinks: 0 };
  });
  const lips = line.flatMap((point, index) => (isLeap(point, line[index + 1]) ? [index] : []));
  for (const lip of line.at(-1)!.leaves < 1 ? [...lips, line.length - 1] : lips) {
    const { own } = sections[lip]!;
    if (lip > 0 && !lips.includes(lip - 1)) sections[lip - 1] = { ...sections[lip - 1]!, own, brinks: M.brink.before };
    sections[lip] = { ...sections[lip]!, brinks: 1 };
  }
  const starts = [0, ...lips.map((lip) => lip + 1)];
  const reaches = starts.map((start, reach): Strip => ({ sheet: 0, under, sections: [...roundedHead(sections[start]!, reach === 0 ? Infinity : M.behindFall), ...sections.slice(start, (lips[reach] ?? line.length - 1) + 1)] }));
  const falls = lips.flatMap((lip) => {
    const [top, foot] = [line[lip]!, line[lip + 1]!];
    if (hops > 0) return cascadeOver(sections[lip]!, places[lip + 1]!, upAt(places[lip]!), (drop) => ledgesOf(drop, hops, keyOf(top.at)));
    const leapt = Math.hypot(foot.at[0] - top.at[0], foot.at[1] - top.at[1]) + M.clearOfRock;
    return sheetsOver(sections[lip]!, upAt(places[lip]!), foot.deep, leapt, top.level - foot.level);
  });
  return [...reaches, ...falls];
}

function trickled({ lip, foot, half: wide }: Trickle, { place, upAt }: WaterStage): readonly Strip[] {
  const [at, down] = [place(...lip), place(...foot)];
  const up = upAt(at);
  const run = sub(down, at);
  const level = sub(run, scale(up, run[0] * up[0] + run[1] * up[1] + run[2] * up[2]));
  const leapt = length(level);
  const along = leapt > 0.05 ? scale(level, 1 / leapt) : normalize(cross(up, Math.abs(up[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]));
  const { half, speed, splashes } = M.trickle;
  const top: Section = { at, along, half: wide ?? half, metres: 0, speed, white: 1, deep: splashes, fallen: 0.02, leaves: 0, bulge: 0, own: keyOf([lip[0], lip[2]]), brinks: wide === undefined ? 0 : 1 };
  const drop = lip[1] - foot[1];
  if (wide !== undefined) return sheetsOver(top, up, splashes, leapt, drop);
  return sheetsOver(top, up, splashes, leapt, drop, [{ ahead: 0, wide: 1 }]).map(({ sections }) => ({ sheet: THREAD_SHEET, sections: sections.map((section) => ({ ...section, bulge: 0 })) }));
}

interface Writing {
  readonly corners: number[];
  readonly triangles: number[];
  readonly pieces: RiverPiece[];
}

function writeStrip({ sheet, sections, under }: Strip, { upAt }: WaterStage, { corners, triangles, pieces }: Writing): void {
  const wide = M.across + 1;
  for (let start = 0; start < sections.length - 1; start += M.piece) {
    const held = sections.slice(start, start + M.piece + 1);
    const first = triangles.length;
    const base = corners.length / M.floats;
    held.forEach((section, row) => {
      const { at, along, half, metres, speed, white, deep, fallen, leaves, bulge } = section;
      const up = upAt(at);
      const aside = cross(along, up);
      for (let column = 0; column < wide; column++) {
        const across = ((2 * column) / M.across - 1) * M.over;
        const { ahead, down } = brinkAt(section, across);
        const lies = add(at, add(scale(aside, across * half), add(scale(along, bulge * (1 - across ** 2) + ahead), scale(up, -down))));
        corners.push(...lies, across * half, ...along, metres, speed, white, fallen > 0 ? -fallen : deep, half, under ? Math.max(leaves, coveredBy(under, lies)) : leaves, sheet);
        if (row === 0 || column === 0) continue;
        const corner = base + row * wide + column;
        triangles.push(corner - wide - 1, corner - wide, corner, corner - wide - 1, corner, corner - 1);
      }
    });
    const middle = scale(held.reduce<Vec3>((sum, { at }) => add(sum, at), [0, 0, 0]), 1 / held.length);
    pieces.push({ middle, reach: Math.max(...held.map(({ at, half }) => Math.hypot(...sub(at, middle)) + half * M.over)), first, count: triangles.length - first, isFalling: held[0]!.fallen > 0 && held.at(-1)!.fallen < WATERFALL_LOOK.dissolves.to });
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
      const at = place(x, level - M.still.under, z);
      const ahead = normalize(sub(place(x, level - M.still.under, z + square), at));
      corners.push(...at, across, ...ahead, z, speed, x, deep, shelves, 0, STILL_SHEET);
      placed.set(key, corner);
      return corner;
    };
    for (let x = west; x < west + tile; x += square) for (let z = south; z < south + tile; z += square) {
      if (past(x + square / 2, z + square / 2) > over) continue;
      const [a, b, c, d] = [cornerAt(x, z), cornerAt(x + square, z), cornerAt(x, z + square), cornerAt(x + square, z + square)];
      triangles.push(a, b, c, c, b, d);
    }
    if (triangles.length > first) pieces.push({ middle: place(west + tile / 2, level, south + tile / 2), reach: tile * Math.SQRT1_2, first, count: triangles.length - first, isStill: true });
  }
}

const watersBeside = (lines: Waters['lines'], { into, index }: Joint, { place }: WaterStage): readonly OtherWater[] =>
  lines[into]!.slice(Math.max(0, index - M.meetsBeside), index + M.meetsBeside + 1).map(({ at: [x, z], level, half }) => ({ at: place(x, level, z), half }));

export function waterBody({ lines, trickles = [], stills = [], hops = 0 }: Waters, stage: WaterStage): RiverBody {
  const writing: Writing = { corners: [], triangles: [], pieces: [] };
  stills.forEach((still) => writeStill(still, stage, writing));
  const joints = jointsOf(lines);
  [...lines.flatMap((line, river) => stripsOf(line, stage, hops, joints[river] && watersBeside(lines, joints[river], stage))), ...trickles.flatMap((trickle) => trickled(trickle, stage))].forEach((strip) => writeStrip(strip, stage, writing));
  return { corners: new Float32Array(writing.corners), triangles: new Uint32Array(writing.triangles), pieces: writing.pieces };
}

export const riverBody = ({ country, netOf, lakesOf, riverAt }: RiverLand, seed: number): RiverBody => waterBody({
  lines: netOf(seed).lines,
  stills: lakesOf(seed).map((lake): StillShown => {
    const [{ deep, speed }] = lake.line as readonly [Line[number]];
    const shelves = Math.min(...lake.line.map(({ half }) => half));
    return { level: lake.level, deep, shelves, slope: 0, takesIn: 0, speed, past: (x, z) => riverAt(directionIn(country, [x, z]), seed)?.toBank ?? Infinity, box: boxRound(lake, M.still.over) };
  }),
}, { place: (x, level, z) => scale(directionIn(country, [x, z]), country.radius + level), upAt: normalize });
