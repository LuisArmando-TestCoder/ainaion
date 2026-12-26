/** @central The shape of a molecule in space. Bonds are springs at the measured size of their atoms, electron pairs around an atom push each other apart, and shared side pairs hold their neighbours in one plane. An atom that shares more pairs than its shell holds lines its partners up in opposite twos. The shape is what these pushes settle into, so angles are found and not stored. */
import { createRng } from '../rng/rng.ts';
import { chargesOf } from './bonding.ts';
import { elementOf } from './elements.ts';
import { type Molecule, neighboursOf } from './molecule.ts';
import { outerElectrons, restingPairs } from './valence.ts';

export const SHAPE = { spring: 11, push: 45, lonePush: 1.32, heavyLonePush: 1.5, straighten: 14, loosensAt: 0.2, unfold: 7, hop: 1.32, loneDistance: 0.75, flatten: 5, crowd: 1.6, crowdReach: 0.82, gather: 0.12, loneStride: 0.05, partGap: 1.1, stride: 0.035, longestStride: 0.12 } as const;

type Point = [number, number, number];
export type Place = readonly [number, number, number];

export interface Shape {
  readonly places: readonly Place[];
  readonly rebond: (molecule: Molecule) => void;
  readonly step: (warmth: number) => number;
}

interface LonePair {
  readonly atom: number;
  readonly aim: Point;
}

interface SidePair {
  readonly from: number;
  readonly to: number;
  readonly normal: Point;
}

const subtract = (a: Place, b: Place): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Place, b: Place): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lengthOf = (a: Place): number => Math.sqrt(dot(a, a)) || 1e-6;
const addTo = (target: Point, by: Place, scale: number): void => {
  target[0] += by[0] * scale;
  target[1] += by[1] * scale;
  target[2] += by[2] * scale;
};
const normalize = (a: Point): void => {
  const length = lengthOf(a);
  a[0] /= length;
  a[1] /= length;
  a[2] /= length;
};

export function bondLength(from: string, to: string, pairs: number): number {
  const a = elementOf(from);
  const b = elementOf(to);
  const radius = (radii: readonly number[]): number => radii[Math.min(pairs, radii.length) - 1]!;
  return radius(a.radii) + radius(b.radii) - 0.05 * Math.min(1.5, Math.abs(a.pull - b.pull));
}

export function lonePairsOf(molecule: Molecule): readonly number[] {
  const elements = molecule.atoms.map(elementOf);
  const pairs = elements.map(() => 0);
  for (const [from, to, shared] of molecule.bonds) {
    pairs[from]! += shared;
    pairs[to]! += shared;
  }
  const charges = chargesOf(elements, pairs, neighboursOf(molecule)) ?? elements.map(() => 0);
  return elements.map((element, atom) => (element.block === 'p' ? Math.max(0, outerElectrons(element) - pairs[atom]! - charges[atom]!) / 2 : 0));
}

function hopsFrom(start: number, neighbours: readonly (readonly number[])[]): number[] {
  const hops = neighbours.map(() => 0);
  const front = [start];
  const seen = new Set(front);
  for (const atom of front) {
    for (const next of neighbours[atom]!) {
      if (seen.has(next)) continue;
      seen.add(next);
      hops[next] = hops[atom]! + 1;
      front.push(next);
    }
  }
  return hops;
}

function linesThrough(symbol: string, shared: readonly number[]): number {
  const element = elementOf(symbol);
  if (element.block !== 'p' || element.period === 2 || shared.some((pairs) => pairs > 1)) return 0;
  return shared.length === 6 ? 3 : Math.max(0, Math.floor((shared.length - restingPairs(element)) / 2));
}

export function createShape(molecule: Molecule, seed = 1, from: readonly (Place | undefined)[] = []): Shape {
  const random = createRng(seed);
  const anyPoint = (reach: number): Point => [(random() - 0.5) * reach, (random() - 0.5) * reach, (random() - 0.5) * reach];
  const places = molecule.atoms.map((_, atom): Point => {
    const known = from[atom];
    return known ? [...known] : anyPoint(2 + 1.6 * Math.cbrt(molecule.atoms.length));
  });
  const pushes: Point[] = places.map(() => [0, 0, 0]);
  let bonds = molecule.bonds;
  let lengths: number[] = [];
  let neighbours: number[][] = [];
  let lone: LonePair[] = [];
  let loneAt: LonePair[][] = [];
  let sides: SidePair[] = [];
  let partOf: number[] = [];
  let hops: number[][] = [];
  let lines: number[] = [];

  const rebond = (next: Molecule): void => {
    bonds = next.bonds;
    lengths = bonds.map(([from, to, pairs]) => bondLength(next.atoms[from]!, next.atoms[to]!, pairs));
    neighbours = neighboursOf(next);
    lone = lonePairsOf(next).flatMap((pairs, atom) => (neighbours[atom]!.length > 1 ? Array.from({ length: Math.ceil(pairs) }, (): LonePair => ({ atom, aim: anyPoint(1) })) : []));
    loneAt = places.map((_, atom) => lone.filter((pair) => pair.atom === atom));
    sides = bonds.flatMap(([from, to, pairs]) => (pairs === 2 && neighbours[from]!.length > 1 && neighbours[to]!.length > 1 ? [{ from, to, normal: anyPoint(1) }] : []));
    lines = next.atoms.map((symbol, atom) => linesThrough(symbol, next.bonds.filter(([from, to]) => from === atom || to === atom).map(([, , pairs]) => pairs)));
    hops = places.map((_, atom) => hopsFrom(atom, neighbours));
    partOf = places.map(() => 0);
    let part = 0;
    const reached = new Set<number>();
    places.forEach((_, start) => {
      if (reached.has(start)) return;
      const front = [start];
      reached.add(start);
      for (const atom of front) {
        partOf[atom] = part;
        for (const other of neighbours[atom]!) {
          if (reached.has(other)) continue;
          reached.add(other);
          front.push(other);
        }
      }
      part++;
    });
  };

  const pushApartAround = (atom: number): void => {
    const near = neighbours[atom]!;
    const arms = near.map((other) => {
      const arm = subtract(places[other]!, places[atom]!);
      const length = lengthOf(arm);
      return { other, length, aim: [arm[0] / length, arm[1] / length, arm[2] / length] as Point, pair: undefined as LonePair | undefined };
    });
    const all = [...arms, ...loneAt[atom]!.map((pair) => ({ other: -1, length: SHAPE.loneDistance, aim: pair.aim, pair }))];
    const crowded = Math.max(1, all.length - 3);
    const lonePush = elementOf(molecule.atoms[atom]!).period > 2 ? SHAPE.heavyLonePush : SHAPE.lonePush;
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i]!;
        const b = all[j]!;
        const gap = subtract(a.aim, b.aim);
        const apart = Math.max(1.05, lengthOf(gap));
        const strength = (SHAPE.push * (a.pair ? lonePush : 1) * (b.pair ? lonePush : 1)) / apart ** 8 / crowded;
        for (const [arm, sign] of [[a, 1], [b, -1]] as const) {
          const along = dot(gap, arm.aim);
          const turn: Point = [gap[0] - along * arm.aim[0], gap[1] - along * arm.aim[1], gap[2] - along * arm.aim[2]];
          if (arm.pair) addTo(arm.pair.aim, turn, sign * strength * SHAPE.loneStride);
          else {
            addTo(pushes[arm.other]!, turn, sign * strength);
            addTo(pushes[atom]!, turn, -sign * strength);
          }
        }
      }
    }
    const [above, below] = loneAt[atom]!;
    if (above && below && lines[atom] === 2) {
      const bend: Point = [above.aim[0] + below.aim[0], above.aim[1] + below.aim[1], above.aim[2] + below.aim[2]];
      for (const pair of [above, below]) addTo(pair.aim, bend, -SHAPE.straighten * SHAPE.loneStride);
    }
    for (const pair of loneAt[atom]!) normalize(pair.aim);
    const taken = new Set<number>();
    const opposite = arms.flatMap((a, i) => arms.slice(i + 1).map((b) => ({ a, b, facing: dot(a.aim, b.aim) }))).sort((a, b) => a.facing - b.facing);
    for (const { a, b } of opposite) {
      if (taken.size >= 2 * lines[atom]! || taken.has(a.other) || taken.has(b.other)) continue;
      taken.add(a.other).add(b.other);
      const bend: Point = [a.aim[0] + b.aim[0], a.aim[1] + b.aim[1], a.aim[2] + b.aim[2]];
      addTo(pushes[a.other]!, bend, -SHAPE.straighten);
      addTo(pushes[b.other]!, bend, -SHAPE.straighten);
      addTo(pushes[atom]!, bend, 2 * SHAPE.straighten);
    }
  };
  const flatten = ({ from, to, normal }: SidePair, firmness: number): void => {
    const pull: Point = [0, 0, 0];
    for (const middle of [from, to]) {
      for (const other of neighbours[middle]!) {
        const arm = subtract(places[other]!, places[middle]!);
        const above = dot(arm, normal);
        addTo(pushes[other]!, normal, -SHAPE.flatten * firmness * above * 0.5);
        addTo(pushes[middle]!, normal, SHAPE.flatten * firmness * above * 0.5);
        addTo(pull, arm, -above);
      }
    }
    addTo(normal, pull, 0.15);
    normalize(normal);
  };
  const keepRoom = (firmness: number): void => {
    for (let a = 0; a < places.length; a++) {
      for (let b = a + 1; b < places.length; b++) {
        if (neighbours[a]!.includes(b)) continue;
        const gap = subtract(places[a]!, places[b]!);
        const apart = lengthOf(gap);
        const isSamePart = partOf[a] === partOf[b];
        const room = SHAPE.crowdReach * (elementOf(molecule.atoms[a]!).radii[0]! + elementOf(molecule.atoms[b]!).radii[0]!) + (isSamePart ? 0.5 : SHAPE.partGap);
        if (apart >= room) continue;
        const strength = (SHAPE.crowd * firmness * (room - apart)) / apart;
        addTo(pushes[a]!, gap, strength);
        addTo(pushes[b]!, gap, -strength);
      }
    }
  };
  const unfold = (looseness: number): void => {
    for (let a = 0; a < places.length; a++) {
      for (let b = a + 1; b < places.length; b++) {
        const steps = hops[a]![b]!;
        if (steps < 2) continue;
        const gap = subtract(places[a]!, places[b]!);
        const apart = lengthOf(gap);
        const strength = (SHAPE.unfold * looseness * (SHAPE.hop * steps ** 0.9 - apart)) / apart / steps;
        addTo(pushes[a]!, gap, strength);
        addTo(pushes[b]!, gap, -strength);
      }
    }
  };
  const spans = (): number[] => places.flatMap((a, index) => places.slice(index + 1).map((b) => lengthOf(subtract(a, b))));

  rebond(molecule);
  return {
    places,
    rebond,
    step: (warmth) => {
      for (const push of pushes) push.fill(0);
      bonds.forEach(([from, to], index) => {
        const arm = subtract(places[to]!, places[from]!);
        const length = lengthOf(arm);
        const strength = (SHAPE.spring * (lengths[index]! - length)) / length;
        addTo(pushes[to]!, arm, strength);
        addTo(pushes[from]!, arm, -strength);
      });
      places.forEach((_, atom) => {
        if (neighbours[atom]!.length > 1) pushApartAround(atom);
      });
      if (warmth > 0) for (const pair of lone) addTo(pair.aim, anyPoint(1), warmth * 0.7);
      const firmness = Math.max(0, 1 - warmth / SHAPE.loosensAt);
      for (const side of sides) flatten(side, firmness);
      keepRoom(firmness);
      if (firmness < 1) unfold(1 - firmness);
      const before = spans();
      const middle: Point = [0, 0, 0];
      places.forEach((place, atom) => {
        const push = pushes[atom]!;
        if (partOf.some((part) => part > 0)) addTo(push, place, -SHAPE.gather);
        if (warmth > 0) addTo(push, anyPoint(1), warmth * 40);
        const stride = Math.min(SHAPE.stride / Math.max(1, neighbours[atom]!.length / 1.6), SHAPE.longestStride / lengthOf(push));
        addTo(place, push, stride);
        addTo(middle, place, 1 / places.length);
      });
      for (const place of places) addTo(place, middle, -1);
      return spans().reduce((most, span, index) => Math.max(most, Math.abs(span - before[index]!)), 0);
    },
  };
}

export const worstStretch = ({ atoms, bonds }: Molecule, places: readonly Place[]): number =>
  bonds.reduce((worst, [from, to, pairs]) => Math.max(worst, Math.abs(lengthOf(subtract(places[from]!, places[to]!)) / bondLength(atoms[from]!, atoms[to]!, pairs) - 1)), 0);

const TRIES = 3;

function strainOf(molecule: Molecule, places: readonly Place[]): number {
  const neighbours = neighboursOf(molecule);
  const stretched = molecule.bonds.reduce((sum, [from, to, pairs]) => sum + (lengthOf(subtract(places[from]!, places[to]!)) / bondLength(molecule.atoms[from]!, molecule.atoms[to]!, pairs) - 1) ** 2 * 20, 0);
  const bent = neighbours.reduce((sum, near, atom) => sum + near.reduce((all, from, index) => all + near.slice(index + 1).reduce((most, to) => most + Math.max(0, 100 - angleBetween(places, from, atom, to)) / 100, 0), 0), 0);
  return stretched + bent;
}

export function settledShape(molecule: Molecule, seed = 1): readonly Place[] {
  const tries = Array.from({ length: TRIES }, (_, index) => {
    const shape = createShape(molecule, seed + index);
    for (let step = 0; step < 900; step++) shape.step(step < 300 ? 0.5 * (1 - step / 300) : 0);
    return { places: shape.places, strain: strainOf(molecule, shape.places) };
  });
  return tries.sort((a, b) => a.strain - b.strain)[0]!.places;
}

export function angleBetween(places: readonly Place[], from: number, middle: number, to: number): number {
  const a = subtract(places[from]!, places[middle]!);
  const b = subtract(places[to]!, places[middle]!);
  return (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / lengthOf(a) / lengthOf(b)))) * 180) / Math.PI;
}

