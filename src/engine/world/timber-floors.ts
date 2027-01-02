/** @central Finds the decks of stairs and bridges under a direction. Several floors may lie over one another there, turn above turn of a spiral, so each is told apart by its own height and the caller picks the one it stands on. The strips between two stations are laid out in small squares, so that one look at one square finds them. */
import { cross, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { Deck } from './timberwork.ts';
import { PLANET } from './terrain-params.ts';

export const TIMBER_FLOORS = { sameWithin: 8, cell: 1.6, margin: 0.75, nosing: 0.16 } as const;

export interface Floor {
  readonly deck: number;
  readonly station: number;
  readonly share: number;
  readonly aside: number;
  readonly past: number;
  readonly radius: number;
}

export interface TimberFloors {
  readonly at: (direction: Vec3, liftOf?: (deck: number, along: number) => number) => readonly Floor[];
}

interface Yard {
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
  readonly nearest: number;
  readonly cells: Map<number, number[]>;
  readonly heads: readonly Vec3[];
  readonly levels: readonly number[];
}

const SAME_PLACE = Math.cos(TIMBER_FLOORS.sameWithin / PLANET.radius);
const STRIDE = 4096;
const NONE: readonly Floor[] = [];
const keyOf = (x: number, z: number): number => (Math.floor(x / TIMBER_FLOORS.cell) + STRIDE / 2) * STRIDE + Math.floor(z / TIMBER_FLOORS.cell) + STRIDE / 2;

function yardOf(deck: Deck): Yard {
  const up = normalize(deck.at.reduce<Vec3>((sum, at) => [sum[0] + at[0], sum[1] + at[1], sum[2] + at[2]], [0, 0, 0]));
  const ahead = normalize(cross(up, Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const aside = cross(up, ahead);
  const cells = new Map<number, number[]>();
  const reach = deck.half + TIMBER_FLOORS.margin;
  deck.at.slice(1).forEach((_, index) => {
    const corners = [index, index + 1].flatMap((station) => {
      const [at, across, along] = [deck.at[station]!, deck.across[station]!, deck.along[station]!];
      const past = (station === 0 ? -1 : station === deck.at.length - 1 ? 1 : 0) * TIMBER_FLOORS.margin;
      return [-reach, reach].map((side) => normalize([0, 1, 2].map((axis) => at[axis]! + across[axis]! * side + along[axis]! * past) as unknown as Vec3));
    });
    const [xs, zs] = [ahead, aside].map((axis) => corners.map((corner) => dot(corner, axis) * PLANET.radius)) as [number[], number[]];
    for (let x = Math.floor(Math.min(...xs) / TIMBER_FLOORS.cell); x <= Math.floor(Math.max(...xs) / TIMBER_FLOORS.cell); x++) {
      for (let z = Math.floor(Math.min(...zs) / TIMBER_FLOORS.cell); z <= Math.floor(Math.max(...zs) / TIMBER_FLOORS.cell); z++) {
        const key = (x + STRIDE / 2) * STRIDE + z + STRIDE / 2;
        cells.set(key, [...(cells.get(key) ?? []), index]);
      }
    }
  });
  const farthest = Math.min(...deck.at.map((at) => dot(normalize(at), up)));
  return { up, ahead, aside, cells, heads: deck.at.map(normalize), levels: deck.at.map(length), nearest: Math.cos(Math.acos(Math.min(1, farthest)) + (reach + 1) / PLANET.radius) };
}

const steppedShare = (share: number): number => {
  const x = Math.max(0, Math.min(1, (share - 0.5) / TIMBER_FLOORS.nosing + 0.5));
  return x * x * (3 - 2 * x);
};

function floorOn(deck: Deck, { heads, levels }: Yard, which: number, index: number, direction: Vec3, liftOf: ((deck: number, along: number) => number) | undefined): Floor | undefined {
  const [a, b] = [deck.at[index]!, deck.at[index + 1]!];
  const low = levels[index]!;
  const radius = low / dot(direction, heads[index]!);
  const point = scale(direction, radius);
  const beyond = (at: Vec3, along: Vec3): number => (point[0] - at[0]) * along[0] + (point[1] - at[1]) * along[1] + (point[2] - at[2]) * along[2];
  const [from, to] = [beyond(a, deck.along[index]!), beyond(b, deck.along[index + 1]!)];
  const [isFirst, isLast] = [index === 0, index === deck.at.length - 2];
  if (from < (isFirst ? -TIMBER_FLOORS.margin : 0) || to >= (isLast ? TIMBER_FLOORS.margin : 0)) return undefined;
  const past = from < 0 ? from : to > 0 ? to : 0;
  const along = from / Math.max(1e-6, from - to);
  const share = Math.max(0, Math.min(1, along));
  const across = deck.across[index]!;
  const next = deck.across[index + 1]!;
  let aside = 0;
  for (let axis = 0; axis < 3; axis++) aside += (point[axis]! - a[axis]! - (b[axis]! - a[axis]!) * share) * (across[axis]! + (next[axis]! - across[axis]!) * share);
  if (Math.abs(aside) > deck.half + TIMBER_FLOORS.margin) return undefined;
  const climbed = deck.isStepped ? steppedShare(share) : along;
  return { deck: which, station: index, share, aside, past, radius: low + (levels[index + 1]! - low) * climbed + (liftOf?.(which, (index + share) / (deck.at.length - 1)) ?? 0) };
}

export function timberFloors(decks: readonly Deck[]): TimberFloors {
  const yards = decks.map(yardOf);
  let about: Vec3 = [0, 0, 0];
  let close: readonly number[] = [];
  const closeTo = (direction: Vec3): readonly number[] => {
    if (dot(direction, about) >= SAME_PLACE) return close;
    about = direction;
    close = yards.flatMap(({ up, nearest }, which) => (Math.acos(Math.min(1, dot(direction, up))) <= Math.acos(nearest) + TIMBER_FLOORS.sameWithin / PLANET.radius ? [which] : []));
    return close;
  };
  return {
    at: (direction, liftOf) => {
      let found: Floor[] | undefined;
      for (const which of closeTo(direction)) {
        const yard = yards[which]!;
        const { up, ahead, aside, nearest, cells } = yard;
        if (direction[0] * up[0] + direction[1] * up[1] + direction[2] * up[2] < nearest) continue;
        const strips = cells.get(keyOf(dot(direction, ahead) * PLANET.radius, dot(direction, aside) * PLANET.radius));
        if (!strips) continue;
        for (const strip of strips) {
          const floor = floorOn(decks[which]!, yard, which, strip, direction, liftOf);
          if (floor) (found ??= []).push(floor);
        }
      }
      return found ?? NONE;
    },
  };
}
