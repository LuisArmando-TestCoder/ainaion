/** @central Cuts a burrow after a plan that somebody drew, beside growBurrow, which finds its own. The plan says which cells there are and which openings join them, the recipe how large an opening of each kind is, and the rock how far a window reaches through it. It is refused where the rock is too thin for a cell or too thick for a window, so a plan can be tried in one place after another. */
import { type Burrow, type BurrowRecipe, type BurrowWindow, type Cell, coverOf, type Doorway, holeAhead, holeAside, isDeep, type Opening, OUTSIDE, type Rock, windowIn } from './burrow.ts';

export type OpeningKind = 'gate' | 'door' | 'arch' | 'window';

export interface PlannedOpening {
  readonly kind: OpeningKind;
  readonly through: 0 | 2;
  readonly at: number;
  readonly from?: string;
  readonly to: string;
}

export interface BurrowPlan {
  readonly cells: readonly Cell[];
  readonly openings: readonly PlannedOpening[];
}

const CLOSES = { gate: 'door', door: 'door', arch: 'never' } as const satisfies Readonly<Record<Exclude<OpeningKind, 'window'>, Doorway['closes']>>;

export function planBurrow(recipe: BurrowRecipe, { cells, openings }: BurrowPlan, rock: Rock): Burrow {
  const cover = coverOf(rock, recipe);
  const bare = cells.find((cell) => !isDeep(cover, cell));
  if (bare) throw new Error(`${bare.name} breaks out of the rock`);
  const named = (name: string): Cell => {
    const cell = cells.find((each) => each.name === name);
    if (!cell) throw new Error(`the plan has no ${name}`);
    return cell;
  };
  const hole = (kind: Exclude<OpeningKind, 'window'>, { from, to, through, at }: PlannedOpening): Doorway => {
    const [beyond, before] = [named(to), from === undefined ? undefined : named(from)];
    const size: Opening = recipe[kind];
    const cut = through === 0 ? holeAhead : holeAside;
    return cut(from ?? OUTSIDE, to, [before ? before.high[through] : 0, beyond.low[through]], beyond.low[1], at, size, CLOSES[kind]);
  };
  const glazed = ({ to, at }: PlannedOpening): { readonly window: BurrowWindow; readonly doorway: Doorway } => {
    const cell = named(to);
    const window = windowIn(rock, recipe, cell, at);
    if (!window) throw new Error(`no window of ${to} reaches the open air`);
    return { window, doorway: holeAhead(OUTSIDE, to, [window.at[0], cell.low[0]], window.at[1], window.at[2], recipe.window, 'glass') };
  };
  const windows = openings.filter(({ kind }) => kind === 'window').map(glazed);
  return {
    cells,
    windows: windows.map(({ window }) => window),
    doorways: [...openings.flatMap((each) => (each.kind === 'window' ? [] : [hole(each.kind, each)])), ...windows.map(({ doorway }) => doorway)],
  };
}
