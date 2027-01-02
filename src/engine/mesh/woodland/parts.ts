/** @central The two kinds of matter the woods are made of: leaves, which are one small folded blade set down many times, and solids, which are tubes, stones and boards baked into one mesh. A tube is triangulated twice over the same corners: `triangles` uses them all, and `coarse` only every few of them, for a trunk seen from afar or by the sun. Beside its matter every corner of a tube keeps how far it stands from the heart of the limb, so the shader knows the limb's own frame: that distance, the share of the way round and the metres along. With the share of the way round it also keeps how far its relief sinks before `coarse` takes over. A limb wears a layered form: it is laid once for eyes near by and once, much plainer, for `coarse`, each as finely as the pixel asks there, and bent by what its `place` says. Every corner and every leaf also keeps how many metres it `gives` in the wind: on a tree what its wood says there (engine/mappings/swaying), on a plant with a soft `stem` more the higher it sits. */
import type { BarkHabitName } from '../../mappings/textures/index.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';

import { PLACELESS, type Place } from '../../mappings/places/index.ts';
import { createLimbFamily, formIn, layLimb, type LayeredForm, type LimbAsked, pixelFrom, type RingedLine, type SeenBetween, trianglesOfLimb, WOOD_FORMS, type WoodForm } from '../../mappings/geometry/index.ts';
import { createGivingWood, type GivesAlong } from '../../mappings/swaying/index.ts';
import { hurried } from '../../math/patience.ts';
import type { WoodStone } from '../../world/woodland/index.ts';
import { degrees, neededPoints } from '../curve.ts';
import { WOOD_STANCE } from '../../world/wood-stance.ts';

export const LEAF_FLOATS = 16;
export const SOLID_FLOATS = 13;
export const MATTER = { bark: 0, stone: 1, soil: 2, board: 3, water: 4, fall: 5, pool: 6, surf: 7, cap: 8, scaly: 9, stringy: 10, smooth: 11, ringed: 12 } as const;

export const WOOD_BARKS = ['scaly', 'stringy', 'smooth', 'ringed'] as const satisfies readonly BarkHabitName[];
export type WoodBark = (typeof WOOD_BARKS)[number] | 'bark';
export const SHAPE = { leaf: 0, blade: 1, petal: 2, spark: 3, sprig: 4 } as const;

export const GIRTH_SPAN = 8;
const GIRTH_MOST = 0.998;
const girthIn = (metres: number): number => Math.min(GIRTH_MOST, metres / GIRTH_SPAN);

export const ROUND_SINKS = { room: 2, perMetre: 1000 } as const;
const roundWith = (round: number, sinks: number): number => Math.round(sinks * ROUND_SINKS.perMetre) * ROUND_SINKS.room + round;

export const SWAYS_GIVES = { perMetre: 1000, mostSways: 0.99 } as const;
const swaysWith = (sways: number, gives: number): number => Math.round(gives * SWAYS_GIVES.perMetre) + Math.min(SWAYS_GIVES.mostSways, sways);

export type Paint = readonly [number, number, number];

export interface Leaf {
  readonly at: Vec3;
  readonly along: Vec3;
  readonly normal: Vec3;
  readonly long: number;
  readonly wide: number;
  readonly paint: Paint;
  readonly open?: number;
  readonly sways?: number;
  readonly shape?: keyof typeof SHAPE;
  readonly glow?: number;
}

export interface LatheRing {
  readonly far: number;
  readonly high: number;
  readonly paint: Paint;
}

export interface LimbSeen {
  readonly closest?: number;
  readonly isOnlyNear?: boolean;
}

export interface StoneSeat {
  readonly at: Vec3;
  readonly size: number;
  readonly turn: number;
}

const UNMOVED: StoneSeat = { at: [0, 0, 0], size: 1, turn: 0 };

export interface Parts {
  readonly place: Place;
  readonly formOf: (form: WoodForm) => LayeredForm;
  readonly leaf: (leaf: Leaf) => void;
  readonly tube: (points: readonly Vec3[], girthAt: (share: number, angle: number) => number, sides: number, paint: Paint, matter?: keyof typeof MATTER) => void;
  readonly limb: (line: RingedLine, form: WoodForm, paint: Paint, seen?: LimbSeen) => void;
  readonly stone: (shape: WoodStone, paint: Paint, seat?: StoneSeat) => void;
  readonly board: (at: Vec3, along: Vec3, up: Vec3, size: Vec3, paint: Paint, glow?: number) => void;
  readonly sheet: (columns: number, rows: number, at: (column: number, row: number) => Vec3, paint: (at: Vec3) => Paint, water?: { readonly foamAt: (column: number, row: number) => number; readonly farAt?: (column: number, row: number) => number; readonly matter?: keyof typeof MATTER }) => void;
  readonly lathe: (ways: readonly Vec3[], rings: readonly LatheRing[], root: Vec3, up: Vec3) => void;
  readonly leaves: () => Float32Array<ArrayBuffer>;
  readonly solids: () => { readonly corners: Float32Array<ArrayBuffer>; readonly triangles: Uint32Array<ArrayBuffer>; readonly coarse: Uint32Array<ArrayBuffer>; readonly bare: number };
}

export const WOOD_LAID = { closest: 2.5, joints: 6, near: 18, afar: 60, most: { near: { around: 32, along: 56 }, afar: { around: 6, along: 7 } }, turns: { near: degrees(12), afar: degrees(40) } } as const;

export const nearFrom = (closest: number = WOOD_LAID.closest): SeenBetween => ({ first: pixelFrom(closest), last: pixelFrom(WOOD_LAID.near) });

const askedFor = (line: RingedLine, form: LayeredForm, seen: SeenBetween, most: LimbAsked['most'], mostTurn: number): LimbAsked => ({ form, seen, most, bends: neededPoints({ points: line.rings.map(({ at }) => at), girths: line.rings.map(({ girth }) => girth) }, mostTurn).map((ring) => ring / (line.rings.length - 1)) });

export const askedNear = (line: RingedLine, form: LayeredForm, { closest = WOOD_LAID.closest }: LimbSeen = {}): LimbAsked => askedFor(line, form, nearFrom(closest), WOOD_LAID.most.near, WOOD_LAID.turns.near);

export const COARSE = { pieces: 4, sides: 5, fewestSides: 3, ofStone: 2 } as const;

const spacedOver = (last: number, steps: number): readonly number[] => Array.from({ length: steps + 1 }, (_, step) => Math.round((step / steps) * last));

const across = (way: Vec3): Vec3 => normalize(cross(way, Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));

const SWAYS_AT = 11;

export interface StemYields {
  readonly gives: number;
  readonly limber: number;
}

const stemGives = ({ gives, limber }: StemYields, metresUp: number): number => (metresUp <= 0 ? 0 : (gives * metresUp * metresUp) / (metresUp + limber));

export interface WoodSort {
  readonly bark?: WoodBark | undefined;
  readonly place?: Place;
  readonly stem?: StemYields | undefined;
}

export function createParts({ bark = 'bark', place = PLACELESS, stem }: WoodSort = {}): Parts {
  const forms = new Map<WoodForm, LayeredForm>();
  const formOf = (form: WoodForm): LayeredForm => {
    const known = forms.get(form) ?? formIn(WOOD_FORMS[form], place);
    forms.set(form, known);
    return known;
  };
  const wood = createGivingWood();
  const family = createLimbFamily();
  const worn = new Map<RingedLine, { readonly gives: GivesAlong; readonly paint: Paint }>();
  const givesAt = (at: Vec3): number => (stem ? stemGives(stem, at[1]) : wood.near(at));
  const leaves: number[] = [];
  const corners: number[] = [];
  const triangles: number[] = [];
  const coarse: number[] = [];
  let bare = 0;
  const corner = (at: Vec3, normal: Vec3, paint: Paint, matter: number, round: number, along: number, gives = givesAt(at)): number => corners.push(...at, matter, ...normal, round, ...paint, along, gives) / SOLID_FLOATS - 1;
  const face = (points: readonly Vec3[], normal: Vec3, paint: Paint, matter: number, glow: number, meshes: readonly number[][] = [triangles, coarse]): number => {
    const [first, second, third, fourth] = points.map((at) => corner(at, normal, paint, matter, glow, 0)) as [number, number, number, number];
    meshes.forEach((mesh) => mesh.push(first, second, third, first, third, fourth));
    return first;
  };
  const layJoints = (): void => hurried(family.joints(() => nearFrom(), WOOD_LAID.most.near)).forEach((patch) => {
    const from = corners.length / SOLID_FLOATS;
    const { gives, paint } = worn.get(patch.line)!;
    for (const { at, normal, angle, along, girth, sinks } of patch.corners) corner(at, normal, paint, MATTER[bark] + girthIn(girth), roundWith(angle / (2 * Math.PI), sinks), along, stem ? undefined : gives(along / patch.line.metres));
    for (const at of patch.triangles) triangles.push(from + at);
  });
  return {
    place,
    formOf,
    leaf: ({ at, along, normal, long, wide, paint, open = 1, sways = 0.3, shape = 'leaf', glow = 0 }) => leaves.push(...at, long, ...along, wide, ...normal, sways, ...paint, SHAPE[shape] + Math.min(0.99, glow > 0 ? glow : open * 0.99)),
    tube: (points, girthAt, sides, paint, matter = bark) => {
      let right = across(normalize(sub(points[1]!, points[0]!)));
      let far = 0;
      const first = corners.length / SOLID_FLOATS;
      points.forEach((point, piece) => {
        const way = normalize(sub(points[Math.min(points.length - 1, piece + 1)]!, points[Math.max(0, piece - 1)]!));
        const flat = sub(right, scale(way, dot(right, way)));
        right = length(flat) > 0.05 ? normalize(flat) : across(way);
        const over = cross(way, right);
        far += piece ? length(sub(point, points[piece - 1]!)) : 0;
        for (let side = 0; side <= sides; side++) {
          const angle = (side / sides) * 2 * Math.PI;
          const out = add(scale(right, Math.cos(angle)), scale(over, Math.sin(angle)));
          const girth = girthAt(piece / (points.length - 1), angle);
          const here = corner(add(point, scale(out, girth)), out, paint, MATTER[matter] + girthIn(girth), side / sides, far);
          if (piece && side) triangles.push(here - sides - 2, here - sides - 1, here - 1, here - 1, here - sides - 1, here);
        }
      });
      const kept = { pieces: spacedOver(points.length - 1, Math.ceil((points.length - 1) / COARSE.pieces)), sides: spacedOver(sides, Math.max(COARSE.fewestSides, Math.ceil(sides / COARSE.sides))) };
      const at = (piece: number, side: number): number => first + piece * (sides + 1) + side;
      kept.pieces.slice(1).forEach((piece, before) => kept.sides.slice(1).forEach((side, beside) => {
        const [below, back] = [kept.pieces[before]!, kept.sides[beside]!];
        coarse.push(at(below, back), at(below, side), at(piece, back), at(piece, back), at(below, side), at(piece, side));
      }));
      bare ||= coarse.length;
    },
    limb: (line, form, paint, seen = {}) => {
      const gives = wood.limb(line, WOOD_STANCE[form]);
      family.add({ line, form: formOf(form), seen: nearFrom(Math.min(WOOD_LAID.joints, seen.closest ?? WOOD_LAID.closest)) });
      worn.set(line, { gives, paint });
      const lay = (mesh: number[], asked: LimbAsked): void => {
        const { rings, around, offsets, normals, sinks } = layLimb(line, asked);
        const first = corners.length / SOLID_FLOATS;
        rings.forEach(({ at, along, girth }, row) => {
          for (let side = 0; side <= around; side++) {
            const from = (row * around + (side % around)) * 3;
            corner(add(at, [offsets[from]!, offsets[from + 1]!, offsets[from + 2]!]), [normals[from]!, normals[from + 1]!, normals[from + 2]!], paint, MATTER[bark] + girthIn(girth), roundWith(side / around, mesh === triangles ? sinks[from / 3]! : 0), along, stem ? undefined : gives(along / line.metres));
          }
        });
        for (const at of trianglesOfLimb({ rings, around })) mesh.push(first + at + Math.floor(at / around));
      };
      lay(triangles, askedNear(line, formOf(form), seen));
      if (seen.isOnlyNear) return;
      lay(coarse, askedFor(line, formOf(form), { first: pixelFrom(WOOD_LAID.near), last: pixelFrom(WOOD_LAID.afar) }, WOOD_LAID.most.afar, WOOD_LAID.turns.afar));
      bare ||= coarse.length;
    },
    stone: ({ reach, lies, laid: [rows, columns], reachToward }, paint, seat = UNMOVED) => {
      const [cos, sin] = [Math.cos(seat.turn), Math.sin(seat.turn)];
      const seated = ([x, y, z]: Vec3): Vec3 => add(seat.at, scale([x * cos - z * sin, y, x * sin + z * cos], seat.size));
      const wayAt = (row: number, column: number): Vec3 => {
        const [tilt, round] = [(row / rows) * Math.PI, (column / columns) * 2 * Math.PI];
        return [Math.sin(tilt) * Math.cos(round), Math.cos(tilt), Math.sin(tilt) * Math.sin(round)];
      };
      const spots = Array.from({ length: (rows + 1) * columns }, (_, index) => {
        const way = wayAt(Math.floor(index / columns), index % columns);
        const { far, deep } = reachToward(way);
        return { at: seated([way[0] * reach[0] * far, lies + way[1] * reach[1] * far, way[2] * reach[2] * far]), deep };
      });
      const spotAt = (row: number, column: number): Vec3 => spots[row * columns + ((column + columns) % columns)]!.at;
      const first = corners.length / SOLID_FLOATS;
      spots.forEach(({ at, deep }, index) => {
        const [row, column] = [Math.floor(index / columns), index % columns];
        const facing = cross(sub(spotAt(row, column + 1), spotAt(row, column - 1)), sub(spotAt(Math.min(rows, row + 1), column), spotAt(Math.max(0, row - 1), column)));
        corner(at, row % rows === 0 ? [0, row ? -1 : 1, 0] : normalize(facing), paint, MATTER.stone, deep, 0);
      });
      ([[triangles, 1], [coarse, COARSE.ofStone]] as const).forEach(([mesh, step]) => {
        for (let row = 0; row < rows; row += step) for (let column = 0; column < columns; column += step) {
          const [here, beside, under, across] = [[row, column], [row, column + step], [row + step, column], [row + step, column + step]].map(([down, along]) => first + down! * columns + (along! % columns)) as [number, number, number, number];
          if (row > 0) mesh.push(here, beside, across);
          if (row + step < rows) mesh.push(here, across, under);
        }
      });
    },
    board: (at, along, up, [long, tall, wide], paint, glow = 0) => {
      const side = normalize(cross(along, up));
      const axes = [scale(along, long / 2), scale(up, tall / 2), scale(side, wide / 2)] as const;
      axes.forEach((out, axis) => [-1, 1].forEach((hand) => {
        const [one, other] = [axes[(axis + 1) % 3]!, axes[(axis + 2) % 3]!];
        const middle = add(at, scale(out, hand));
        face([add(add(middle, one), other), add(sub(middle, one), other), sub(sub(middle, one), other), sub(add(middle, one), other)], normalize(scale(out, hand)), paint, MATTER.board, glow);
      }));
    },
    sheet: (columns, rows, at, paint, water) => {
      const first = corners.length / SOLID_FLOATS;
      for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
        const here = at(column, row);
        const normal = normalize(cross(sub(at(column, row + 1), at(column, row - 1)), sub(at(column + 1, row), at(column - 1, row))));
        corner(here, normal, paint(here), water ? MATTER[water.matter ?? 'water'] : MATTER.soil, water?.foamAt(column, row) ?? 0, water?.farAt?.(column, row) ?? row);
        if (row && column) {
          const index = first + row * (columns + 1) + column;
          [triangles, coarse].forEach((mesh) => mesh.push(index, index - 1, index - columns - 1, index - 1, index - columns - 2, index - columns - 1));
        }
      }
    },
    lathe: (ways, rings, root, up) => {
      rings.forEach(({ far, high, paint }, ring) => {
        const [before, after] = [rings[Math.max(0, ring - 1)]!, rings[Math.min(rings.length - 1, ring + 1)]!];
        const [outward, upward] = [before.high - after.high, after.far - before.far];
        ways.forEach((way, column) => {
          const here = corner(add(add(root, scale(way, far)), scale(up, high)), normalize(add(scale(way, outward), scale(up, upward))), paint, MATTER.cap, column / (ways.length - 1), ring / (rings.length - 1));
          if (ring && column) triangles.push(here - ways.length - 1, here - ways.length, here - 1, here - 1, here - ways.length, here);
        });
      });
    },
    leaves: () => {
      const swaying = Float32Array.from(leaves);
      for (let at = 0; at < leaves.length; at += LEAF_FLOATS) swaying[at + SWAYS_AT] = swaysWith(leaves[at + SWAYS_AT]!, givesAt([leaves[at]!, leaves[at + 1]!, leaves[at + 2]!]));
      return swaying;
    },
    solids: () => {
      layJoints();
      return { corners: Float32Array.from(corners), triangles: Uint32Array.from(triangles), coarse: Uint32Array.from(coarse), bare: bare || coarse.length };
    },
  };
}
