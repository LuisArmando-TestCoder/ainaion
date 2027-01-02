/** @central The stone of a rock as it is seen and felt: its plain body (rock-shapes.ts) with the layers of its stone on it (mappings/geometry/forms/stone.ts), at every level of fineness. A column of the skin is worked out when the mesh asks for it, when somebody comes near (`layToward`), or beside the world while it opens (`finestColumnsPatiently`, app/stones), and kept. A question never lays one: about a column that is not there yet it gets the plain body. Feet and hands ask the columns of the finest level, which are the very ones the near mesh is drawn from, so what is seen is what is solid. `seatAt` says where a ring of the plan (or a place between two) has come to lie, for whatever was planned on it, such as a tree on a shelf. Layers stand out of steep stone; what lies level stays nearly as the plan has it (`treads`), since stairs, trees and feet rest on it. Which way a layer stands out is judged over a stretch as long as the layers are high (`leansOver`), and no ring sinks farther below the one under it than the plan does, so the skin never folds into itself. Each corner also carries how `deep` it lies among the layers and its `course`, for whoever paints it. ROCK_STONES says which stone a kind is made of. The finest level has `finest` sides, more on a wide rock, so its corners stand no more than `apart` metres from each other. */
import { type BodyLevel, courseAt, keptByCourses, levelsFor, type Relief, STANDS_OUT, STONE_FORMS, type StoneForm, stoneRelief } from '../mappings/geometry/index.ts';
import { columnBody, type LayeredBody } from '../mappings/collision/index.ts';
import type { Patient } from '../math/patience.ts';
import type { Vec3 } from '../math/vec3.ts';
import { smoothstep } from './noise.ts';
import { NO_ROCK, ROCK_KINDS, type RockColumn, type RockColumns, type RockKind, type RockModel, type RockOutline, rockOutline, topOfColumns } from './rock-shapes.ts';
import { FULL_TURN } from './turns.ts';

export const ROCK_STONES: Readonly<Record<RockKind, StoneForm>> = { mesa: STONE_FORMS.canyon, butte: STONE_FORMS.canyon, spire: STONE_FORMS.canyon, pillar: STONE_FORMS.sandstone, meteor: STONE_FORMS.meteor, boulder: STONE_FORMS.boulder, bluff: STONE_FORMS.sandstone };

export const ROCK_SKIN = { finest: [160, 320], apart: 0.4, closest: 0.6, leansOver: 0.45, steep: [0.3, 0.75], heart: [0.02, 0.2], deepens: 1.1, bodyTall: 1.2 } as const;

const COLUMN = { out: 0, rise: 1, deep: 2, course: 3, floats: 4 } as const;

export interface SkinLevel extends BodyLevel {
  readonly rings: readonly number[];
  readonly cornerAt: CornerOn;
  readonly columnAt: (segment: number) => Float32Array;
  readonly isLaid: (segment: number) => boolean;
  readonly take: (columns: Float32Array) => void;
}

export interface RockSkin {
  readonly kind: RockKind;
  readonly levels: readonly SkinLevel[];
  readonly body: LayeredBody;
  readonly hull: LayeredBody;
  readonly topAt: (ahead: number, aside: number, spreads?: number) => number;
  readonly layToward: (ahead: number, aside: number, within: number) => boolean;
  readonly take: (columns: Float32Array) => void;
  readonly seatAt: (ring: number, angle: number) => readonly [out: number, rise: number];
}

export const outIn = (column: Float32Array, ring: number): number => column[ring * COLUMN.floats + COLUMN.out]!;
export const riseIn = (column: Float32Array, ring: number): number => column[ring * COLUMN.floats + COLUMN.rise]!;
export const deepIn = (column: Float32Array, ring: number): number => column[ring * COLUMN.floats + COLUMN.deep]!;
export const courseIn = (column: Float32Array, ring: number): number => column[ring * COLUMN.floats + COLUMN.course]!;

function ringsFor({ kept, metres }: RockOutline, apart: number): readonly number[] {
  return kept.flatMap((share, index) => {
    const next = kept[index + 1];
    if (next === undefined) return [share];
    const steps = Math.max(1, Math.round(((next - share) * metres) / apart));
    return Array.from({ length: steps }, (_, step) => share + ((next - share) * step) / steps);
  });
}

function reachOver(column: Float32Array, ring: number, metres: number): number {
  const until = riseIn(column, ring) + metres;
  let most = outIn(column, ring);
  for (let above = ring + 1; above * COLUMN.floats < column.length && riseIn(column, above) < until; above++) most = Math.max(most, outIn(column, above));
  return most;
}

interface Stone {
  readonly outline: RockOutline;
  readonly form: StoneForm;
  readonly own: number;
  readonly reach: number;
  readonly widest: number;
}

type CornerOn = (share: number, angle: number) => readonly number[];

function cornerOn({ outline, form, own, widest }: Stone, { first, last }: BodyLevel, apart: number): CornerOn {
  const { courses } = form;
  const relief = stoneRelief(keptByCourses(form, apart), { first, last });
  const most = form.layers.reduce((sum, { stands }) => sum + stands, 0);
  const felt: Relief = { whole: 0, lasting: 0 };
  const probe = (ROCK_SKIN.leansOver * most) / outline.metres;
  return (share, angle) => {
    const [out, rise] = outline.pointAt(share, angle);
    const at: Vec3 = [Math.cos(angle) * out, rise, Math.sin(angle) * out];
    const course = courseAt(courses, at, own);
    if (share >= 1) return [out, rise, 0.5, course];
    const [lowOut, lowRise] = outline.pointAt(Math.max(0, share - probe), angle);
    const [highOut, highRise] = outline.pointAt(Math.min(1, share + probe), angle);
    const way = Math.hypot(highOut - lowOut, highRise - lowRise) || 1;
    const [outward, upward] = [(highRise - lowRise) / way, (lowOut - highOut) / way];
    const stands = relief({ at, course, own }, felt).whole;
    const wears = (form.treads + (1 - form.treads) * smoothstep(ROCK_SKIN.steep[0], ROCK_SKIN.steep[1], outward)) * smoothstep(ROCK_SKIN.heart[0], ROCK_SKIN.heart[1], out / outline.pointAt(0, angle)[0]);
    const raised = (stands - form.sunk) * wears;
    const deep = Math.min(1, Math.max(0, 0.5 + (ROCK_SKIN.deepens * stands * wears) / most));
    return [Math.min(widest, Math.max(0, out + outward * raised)), rise + upward * raised, deep, course];
  };
}

function columnOf(outline: RockOutline, cornerAt: CornerOn, rings: readonly number[], angle: number): Float32Array {
  const column = new Float32Array(rings.length * COLUMN.floats);
  let [plainBelow, below] = [-Infinity, -Infinity];
  rings.forEach((share, ring) => {
    const [, plain] = outline.pointAt(share, angle);
    const at = ring * COLUMN.floats;
    column.set(cornerAt(share, angle), at);
    column[at + COLUMN.rise] = Math.max(column[at + COLUMN.rise]!, below + Math.min(0, plain - plainBelow));
    [plainBelow, below] = [plain, column[at + COLUMN.rise]!];
  });
  return column;
}

function laidAt(stone: Stone, level: BodyLevel): SkinLevel {
  const apart = (FULL_TURN * stone.reach) / level.around;
  const rings = ringsFor(stone.outline, apart);
  const cornerAt = cornerOn(stone, level, apart);
  const columns: (Float32Array | undefined)[] = Array.from({ length: level.around });
  const floats = rings.length * COLUMN.floats;
  const take = (whole: Float32Array): void => columns.forEach((_, segment) => (columns[segment] ??= whole.subarray(segment * floats, (segment + 1) * floats)));
  return { ...level, rings, cornerAt, take, isLaid: (segment) => columns[segment] !== undefined, columnAt: (segment) => (columns[segment] ??= columnOf(stone.outline, cornerAt, rings, (segment / level.around) * FULL_TURN)) };
}

const sidesOn = (reach: number): number => Math.round(Math.min(ROCK_SKIN.finest[1], Math.max(ROCK_SKIN.finest[0], (FULL_TURN * reach) / ROCK_SKIN.apart)));

export type SkinnedModel = Pick<RockModel, 'kind' | 'variant' | 'widest' | 'top'>;

export interface SkinAsk {
  readonly model: SkinnedModel;
  readonly seed: number;
}

export function* finestColumnsPatiently({ model, seed }: SkinAsk): Patient<Float32Array<ArrayBuffer>> {
  const [{ rings, around, columnAt }] = rockSkin(model, seed).levels as [SkinLevel];
  const floats = rings.length * COLUMN.floats;
  const whole = new Float32Array(around * floats);
  for (let segment = 0; segment < around; segment++) {
    whole.set(columnAt(segment), segment * floats);
    yield;
  }
  return whole;
}

export function rockSkin({ kind, variant, widest, top }: SkinnedModel, seed: number): RockSkin {
  const form = ROCK_STONES[kind];
  const outline = rockOutline(kind, variant, seed);
  const { reach } = ROCK_KINDS[kind];
  const stone = { outline, form, own: variant / 7, reach, widest };
  const levels = levelsFor(reach, sidesOn(reach), ROCK_SKIN.closest * STANDS_OUT.pixel).map((level) => laidAt(stone, level));
  const [{ rings, around, cornerAt, columnAt, isLaid, take }] = levels as [SkinLevel];
  const [fine, plain]: [(RockColumn | undefined)[], (RockColumn | undefined)[]] = [[], []];
  const asFelt = (out: Float32Array): RockColumn => ({ out, rise: out.subarray(COLUMN.rise) });
  const plainCorner: CornerOn = (share, angle) => outline.pointAt(share, angle);
  const feltAt = (segment: number): RockColumn => (isLaid(segment) ? (fine[segment] ??= asFelt(columnAt(segment))) : (plain[segment] ??= asFelt(columnOf(outline, plainCorner, rings, (segment / around) * FULL_TURN))));
  const columns: RockColumns = { rings: rings.length, segments: around, stride: COLUMN.floats, columnAt: feltAt };
  const seatAt = (ring: number, angle: number): readonly [number, number] => {
    const [low, high] = [outline.planned[Math.floor(ring)]!, outline.planned[Math.ceil(ring)]!];
    const [out, rise] = cornerAt(low + (high - low) * (ring % 1), angle) as [number, number];
    return [out, rise];
  };
  const plan = { rings: rings.length, around, widest, tall: top + form.layers.reduce((sum, { stands }) => sum + stands, 0), riseAt: (ring: number, side: number) => riseIn(feltAt(side).out, ring), isSettled: isLaid };
  const body = columnBody({ ...plan, outAt: (ring, side) => outIn(feltAt(side).out, ring) });
  const hull = columnBody({ ...plan, outAt: (ring, side) => reachOver(feltAt(side).out, ring, ROCK_SKIN.bodyTall) });
  const layToward = (ahead: number, aside: number, within: number): boolean => {
    const facing = Math.round((Math.atan2(aside, ahead) / FULL_TURN) * around);
    const most = Math.min(around / 2, (within / (FULL_TURN * Math.hypot(ahead, aside))) * around);
    for (let beside = 0; beside <= most; beside++) for (const way of [beside, -beside]) {
      const segment = (((facing + way) % around) + around) % around;
      if (isLaid(segment)) continue;
      columnAt(segment);
      return true;
    }
    return false;
  };
  return { kind, levels, body, hull, seatAt, layToward, take, topAt: (ahead, aside, spreads) => (Math.hypot(ahead, aside) >= widest ? NO_ROCK : topOfColumns(columns, ahead, aside, spreads)) };
}
