/** @central The line meshes the laboratory only knows while it runs: a molecule from the shelf, an atom with its shells of electrons, and two atoms with the pair they share. A mesh is only worked out when its place comes near the screen. */
import { add, cross, normalize, scale, type Vec3 } from '../../engine/math/index.ts';
import { type Element, elementOf, type Molecule, type Place } from '../../engine/matter/index.ts';
import { type Ball, ballsAndEdges, type Form, type Line, lineModel, type Movement } from '../pictures/line-form.ts';
import type { LineModel } from '../pictures/line-models.ts';

export const WIRE_FORMS = { roundUpTo: 8, bondGap: 0.14, ringSteps: 28, nucleus: 0.62, firstShell: 1.1, betweenShells: 0.42, tilt: 0.55, electron: 0.1, tick: 0.09, pairAt: 1.25, pairGap: 0.13 } as const;

const TURN = 2 * Math.PI;
export const wireRadius = (symbol: string): number => 0.24 + elementOf(symbol).radii[0]! * 0.3;

const withLines = ({ frames: [corners], faces, lines }: Form, strands: readonly (readonly Vec3[])[]): Form => {
  const points = [...corners!];
  const drawn = strands.flatMap((strand) => {
    const first = points.length;
    points.push(...strand);
    return strand.slice(1).map((_, index): Line => [first + index, first + index + 1]);
  });
  return { frames: [points], faces, lines: [...lines, ...drawn] };
};

export function wireMolecule({ atoms, bonds }: Molecule, places: readonly Place[]): Form {
  const balls = atoms.map((symbol, atom): Ball => ({ at: places[atom]!, size: wireRadius(symbol) }));
  const rods = bonds.flatMap(([from, to, pairs]) => {
    const [one, other] = [balls[from]!, balls[to]!];
    const along = normalize(add(other.at, scale(one.at, -1)));
    const aside = normalize(cross(along, Math.abs(along[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const count = Math.min(3, pairs);
    return Array.from({ length: count }, (_, index) => {
      const shift = scale(aside, (index - (count - 1) / 2) * WIRE_FORMS.bondGap);
      return [add(add(one.at, scale(along, one.size)), shift), add(add(other.at, scale(along, -other.size)), shift)];
    });
  });
  return withLines(ballsAndEdges(balls, [], atoms.length <= WIRE_FORMS.roundUpTo ? 1 : 0), rods);
}

export function wireAtom({ shells }: Element): Form {
  const onShell = (shell: number, share: number, out = 0): Vec3 => {
    const radius = WIRE_FORMS.firstShell + shell * WIRE_FORMS.betweenShells + out;
    const tilt = WIRE_FORMS.tilt * (shell % 2 ? -1 : 1);
    const [x, z] = [radius * Math.cos(TURN * share), radius * Math.sin(TURN * share)];
    return [x, z * Math.sin(tilt), z * Math.cos(tilt)];
  };
  const outer = shells.length - 1;
  const electrons = Array.from({ length: shells[outer]! }, (_, index): Ball => ({ at: onShell(outer, index / shells[outer]!), size: WIRE_FORMS.electron }));
  const rings = shells.map((_, shell) => Array.from({ length: WIRE_FORMS.ringSteps + 1 }, (__, step) => onShell(shell, step / WIRE_FORMS.ringSteps)));
  const ticks = shells.slice(0, outer).flatMap((count, shell) => Array.from({ length: count }, (_, index) => [-1, 1].map((side) => onShell(shell, index / count, side * WIRE_FORMS.tick))));
  return withLines(ballsAndEdges([{ at: [0, 0, 0], size: WIRE_FORMS.nucleus }, ...electrons], [], 0), [...rings, ...ticks]);
}

export function wirePair(one: Element, other: Element, lean: number): Form {
  const [left, right] = [one, other].map(({ symbol }, index): Ball => ({ at: [index ? WIRE_FORMS.pairAt : -WIRE_FORMS.pairAt, 0, 0], size: 1.25 * wireRadius(symbol) })) as [Ball, Ball];
  const [from, to] = [left.at[0] + left.size, right.at[0] - right.size];
  const middle = (from + to) / 2 + (lean * (to - from)) / 2;
  return ballsAndEdges([left, right, ...[1, -1].map((side): Ball => ({ at: [middle, side * WIRE_FORMS.pairGap, 0], size: WIRE_FORMS.electron }))], [[0, 1]], 1);
}

export interface WireShelf {
  readonly models: Readonly<Record<string, () => LineModel>>;
  readonly keep: (name: string, form: () => Form, movement?: Partial<Movement>) => string;
}

export function createWireShelf(): WireShelf {
  const models: Record<string, () => LineModel> = {};
  return {
    models,
    keep: (name, form, movement) => {
      models[name] ??= () => lineModel(name, form(), movement);
      return name;
    },
  };
}
