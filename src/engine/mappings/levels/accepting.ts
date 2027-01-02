/** @central What takes what. Anything may accept: a chair accepts a person, a table accepts small things, later a field accepts a crop. An `Accepting` says which type it takes, or which single one, what the accepted does there, the patch of it where that happens, and the limits. An `Accepted` says what it is, as one or more types, and how large and heavy it is. Neither knows the other, so a new thing works with everything that takes its type the moment it declares itself. A patch lies in the space of whatever owns it, with y up: `at` is the floor beneath its middle, `tall` how high its top lies over that floor, `turn` the way it faces from x toward z, `deep` half its length that way and `half` half its length across. A thing stands on its `footing`, half as long and half as wide as `out`. What a hand can take up has a `Hold`: by the stem from any side, or by the rim on the side from which one comes. */
export type TypeId = string;
export type Spot = readonly [x: number, y: number, z: number];

export interface Patch {
  readonly at: Spot;
  readonly tall: number;
  readonly turn: number;
  readonly half: number;
  readonly deep: number;
  readonly isRound?: boolean;
}

export interface Limits {
  readonly most: number;
  readonly tall: number;
  readonly kilograms: number;
  readonly apart: number;
}

export type Doing = { readonly does: 'sits'; readonly leans?: number; readonly gives?: number } | { readonly does: 'lies'; readonly gives?: number } | { readonly does: 'stands' };

export interface Accepting {
  readonly takes: TypeId;
  readonly only?: string;
  readonly how: Doing;
  readonly where: Patch;
  readonly limits: Limits;
}

export interface Footing {
  readonly out: readonly [ahead: number, across: number];
  readonly isRound?: boolean;
}

export interface Accepted {
  readonly id?: string;
  readonly types: readonly TypeId[];
  readonly footing: Footing;
  readonly tall: number;
  readonly kilograms: number;
}

export type Hold = { readonly by: 'stem'; readonly up: number; readonly radius: number; readonly kilograms: number } | { readonly by: 'rim'; readonly up: number; readonly radius: number; readonly kilograms: number; readonly out: readonly [ahead: number, across: number]; readonly isRound?: boolean };

export interface Drink {
  readonly brim: number;
  readonly out: number;
}

export interface Gripped {
  readonly at: Spot;
  readonly along: Spot;
}

export function grippedFrom(hold: Hold, angle: number): Gripped {
  if (hold.by === 'stem') return { at: [0, hold.up, 0], along: [0, 1, 0] };
  const [ahead, across] = hold.out;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  if (hold.isRound) return { at: [cos * (ahead - hold.radius), hold.up, sin * (ahead - hold.radius)], along: [-sin, 0, cos] };
  return Math.abs(cos) * across > Math.abs(sin) * ahead ? { at: [Math.sign(cos) * (ahead - hold.radius), hold.up, 0], along: [0, 0, Math.sign(cos)] } : { at: [0, hold.up, Math.sign(sin) * (across - hold.radius)], along: [-Math.sign(sin), 0, 0] };
}

export type Refusal = 'another type' | 'another one' | 'full' | 'too tall' | 'too heavy' | 'too wide';

export function refusalOf({ takes, only, where, limits }: Accepting, thing: Accepted, held = 0): Refusal | null {
  if (!thing.types.includes(takes)) return 'another type';
  if (only !== undefined && only !== thing.id) return 'another one';
  if (held >= limits.most) return 'full';
  if (thing.tall > limits.tall) return 'too tall';
  if (thing.kilograms > limits.kilograms) return 'too heavy';
  const [narrow, wide] = [Math.min(...thing.footing.out), Math.max(...thing.footing.out)];
  return narrow > Math.min(where.half, where.deep) || wide > Math.max(where.half, where.deep) ? 'too wide' : null;
}

export function movedPatch(patch: Patch, [x, y, z]: Spot, turn: number): Patch {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [ax, ay, az] = patch.at;
  return { ...patch, at: [ax * cos - az * sin + x, ay + y, ax * sin + az * cos + z], turn: patch.turn + turn };
}

export const movedAccepting = (accepting: Accepting, to: Spot, turn: number): Accepting => ({ ...accepting, where: movedPatch(accepting.where, to, turn) });
