/** @central How strongly atoms hold each other. One set of universal constants turns the measured size, pull and shell of any two atoms into the strength of their bond in kJ/mol. The constants are set by scripts/matter/fit-bonding.ts against measured molecules, never by hand. */
import constants from '../../../assets/matter/bonding.json' with { type: 'json' };
import { type Element, elementOf } from './elements.ts';
import { type Molecule, neighboursOf } from './molecule.ts';
import { mostPairs, outerElectrons, restingPairs } from './valence.ts';

export type BondingConstants = typeof constants;
export const BONDING: BondingConstants = constants;
export const IMPOSSIBLE = -1e6;
const UNWILLING = 500;
const STRONG_PULL = 0.6;
const OXYGEN_PULL = 3.61;

const METAL_BLOCKS = 'df';

export interface PairStrength {
  readonly shared: number;
  readonly lopsided: number;
  readonly crowding: number;
  readonly second: number;
  readonly third: number;
}

const hasSide = ({ block, group }: Element): boolean => block !== 's' && group !== 11 && group !== 12;

function gripOf(element: Element, k: BondingConstants): number {
  const { block, symbol, radii, period } = element;
  const size = radii[0]!;
  if (symbol === 'H') return k.gripH;
  if (block === 's') return k.gripS;
  if (block !== 'p') return k.gripD;
  const swell = period > 2 ? k.heavyGrip : 1 / (1 + (outerElectrons(element) > 4 ? k.ownCrowding : 0));
  return k.gripP * size ** -k.gripFall * swell;
}

export function pairStrength(a: Element, b: Element, k: BondingConstants = BONDING): PairStrength {
  const distance = a.radii[0]! + b.radii[0]!;
  const pull = Math.abs(a.pull - b.pull);
  const sideWays = (k.side * (a.radii[0]! * b.radii[0]!) ** (-k.sideFall / 2) + k.sidePull * pull) * (hasSide(a) && hasSide(b) ? 1 : 0);
  return {
    shared: Math.sqrt(gripOf(a, k) * gripOf(b, k)),
    lopsided: (k.ionic * pull ** k.ionicPower) / (1 + (pull / k.ionicLimit) ** 2) / distance ** k.ionicFall,
    crowding: k.crowding * Math.exp(-(distance - 1.3) / k.crowdingReach),
    second: sideWays,
    third: sideWays * k.third,
  };
}

const loneElectrons = (element: Element, pairs: number): number => (element.block === 'p' ? Math.max(0, outerElectrons(element) - pairs) / 2 : 0);

export function chargesOf(elements: readonly Element[], pairs: readonly number[], neighbours: readonly (readonly number[])[]): readonly number[] | undefined {
  const charges = elements.map((element, atom): number => {
    if (element.period !== 2 || element.block !== 'p') return 0;
    const extra = pairs[atom]! - restingPairs(element);
    if (extra <= 0) return 0;
    return element.group === 13 ? -1 : 1;
  });
  let owed = charges.reduce((sum, charge) => sum + charge, 0);
  if (owed === 0) return charges;
  const giver = Math.sign(owed);
  const canBalance = (atom: number): boolean => {
    const element = elements[atom]!;
    if (charges[atom] !== 0 || giver < 0 || element.block !== 'p' || element.group < 14) return false;
    return pairs[atom] === restingPairs(element) - 1;
  };
  charges.forEach((charge, atom) => {
    if (charge !== giver || owed === 0) return;
    const near = neighbours[atom]!.filter(canBalance).sort((a, b) => elements[b]!.pull - elements[a]!.pull)[0];
    const chosen = near ?? elements.findIndex((_, other) => canBalance(other));
    if (chosen < 0) return;
    charges[chosen] = -giver;
    owed -= giver;
  });
  return owed === 0 ? charges : undefined;
}

const LARGEST_WALK = 512;
const walk = { order: new Uint16Array(LARGEST_WALK), seen: new Uint32Array(LARGEST_WALK), round: 0 };

export function smallestRing(from: number, to: number, neighbours: readonly (readonly number[])[], largest = 6): number {
  const { order, seen } = walk;
  const round = ++walk.round;
  let first = 0;
  let end = 1;
  order[0] = from;
  seen[from] = round;
  for (let size = 2; size <= largest; size++) {
    const last = end;
    for (; first < last; first++) {
      const near = neighbours[order[first]!]!;
      for (let index = 0; index < near.length; index++) {
        const step = near[index]!;
        if (step === to) {
          if (size === 2) continue;
          return size;
        }
        if (seen[step] === round) continue;
        seen[step] = round;
        order[end++] = step;
      }
    }
  }
  return 0;
}

export interface Holding {
  readonly total: number;
  readonly perBond: readonly number[];
  readonly charges: readonly number[];
}

const hasEmptyRoom = (element: Element, pairs: number): boolean => (element.group === 13 || element.group === 2) && pairs + (element.group === 13 ? 0 : 1) < 4 && element.period < 4;

export type PairTable = (a: Element, b: Element) => PairStrength;

export function createPairTable(k: BondingConstants = BONDING): PairTable {
  const known = new Map<number, PairStrength>();
  return (a, b) => {
    const key = Math.min(a.number, b.number) * 128 + Math.max(a.number, b.number);
    const found = known.get(key) ?? pairStrength(a, b, k);
    known.set(key, found);
    return found;
  };
}

const defaultPairs = createPairTable();

function atomCost(element: Element, pairs: number, k: BondingConstants): number {
  let cost = 0;
  const outer = outerElectrons(element);
  if (element.block === 'p' && element.period > 2 && outer > 4) cost += k.stretch * element.ionization * Math.max(0, Math.ceil((pairs - restingPairs(element)) / 2));
  if (METAL_BLOCKS.includes(element.block)) cost += (k.strip * pairs * (pairs - 1)) / 2;
  return cost;
}

export function holdingOf(molecule: Molecule, k: BondingConstants = BONDING, pairTable: PairTable = defaultPairs): Holding {
  const elements = molecule.atoms.map(elementOf);
  const neighbours = neighboursOf(molecule);
  const pairs = elements.map(() => 0);
  const sideways = elements.map(() => 0);
  for (const [from, to, shared] of molecule.bonds) {
    pairs[from]! += shared;
    pairs[to]! += shared;
    sideways[from]! += shared - 1;
    sideways[to]! += shared - 1;
  }
  const charges = chargesOf(elements, pairs, neighbours);
  if (!charges || elements.some((element, atom) => pairs[atom]! > mostPairs(element))) return { total: IMPOSSIBLE, perBond: molecule.bonds.map(() => 0), charges: elements.map(() => 0) };
  let total = 0;
  const lone = elements.map((element, atom) => loneElectrons(element, pairs[atom]! + charges[atom]!));
  const meekPairs = (atom: number): number =>
    molecule.bonds.reduce((sum, [from, to, shared]) => {
      const other = from === atom ? to : to === atom ? from : -1;
      return other < 0 || elements[other]!.pull > elements[atom]!.pull ? sum : sum + shared;
    }, 0);
  const isLonePair = (from: number, to: number): boolean => [from, to].every((atom) => neighbours[atom]!.length === 1 && elements[atom]!.group === 16);
  const facesStrongPull = molecule.atoms.map(() => false);
  for (const [from, to, shared] of molecule.bonds) {
    if (shared !== 2) continue;
    if (elements[to]!.pull - elements[from]!.pull > STRONG_PULL) facesStrongPull[from] = true;
    if (elements[from]!.pull - elements[to]!.pull > STRONG_PULL) facesStrongPull[to] = true;
  }
  const canLend = (middle: number, end: number): boolean => facesStrongPull[middle]! && lone[middle] === 0 && lone[end]! > 0 && elements[middle]!.period === 2 && elements[end]!.period === 2;
  const lending = (middle: number, end: number): number => {
    if (!canLend(middle, end)) return 0;
    const lenders = neighbours[middle]!.filter((other) => other === end || (pairs[other] === neighbours[other]!.length && canLend(middle, other))).length;
    return (OXYGEN_PULL / elements[end]!.pull) ** 2 / Math.sqrt(lenders);
  };
  const canFeed = (middle: number, end: number): boolean => facesStrongPull[middle]! && lone[middle] === 0 && elements[end]!.symbol === 'C';
  const straightness = (middle: number, end: number): number => {
    if (sideways[middle] !== 2 || elements[middle]!.period !== 2 || lone[middle] !== 0 || neighbours[middle]!.length !== 2) return 0;
    const far = neighbours[middle]!.find((atom) => atom !== end)!;
    return Math.sqrt(lone[end]! * lone[far]!) / 4;
  };
  const perBond = molecule.bonds.map(([from, to, shared]) => {
    const a = elements[from]!;
    const b = elements[to]!;
    const strength = pairTable(a, b);
    let bond = strength.shared + strength.lopsided;
    bond -= (strength.crowding * Math.sqrt(lone[from]! * lone[to]!)) / shared ** k.crowdingEase;
    if (hasEmptyRoom(a, pairs[from]!) || hasEmptyRoom(b, pairs[to]!)) bond += (k.lends * Math.min(2, Math.max(lone[from]!, lone[to]!))) / (a.radii[0]! + b.radii[0]!);
    if (shared > 1) bond += strength.second;
    if (shared > 2) bond += strength.third * (shared - 2);
    const spareSide = (atom: number): boolean => sideways[atom]! > shared - 1;
    if (shared === 1 && spareSide(from) && spareSide(to)) bond += k.besideSide;
    if (shared === 1) bond += k.besideLone * (lending(from, to) + lending(to, from));
    if (shared === 1 && (canFeed(from, to) || canFeed(to, from))) bond += k.besideCarbon;
    if (shared === 3) bond += k.faceAway * (lone[from]! + lone[to]!);
    if (shared === 2 && isLonePair(from, to)) bond -= k.halfFilled / a.period;
    if (shared === 2) bond += k.straight * (straightness(from, to) + straightness(to, from));
    if (neighbours[from]!.length > 1 && neighbours[to]!.length > 1) {
      const ring = smallestRing(from, to, neighbours);
      if (ring === 3) bond -= k.ringOfThree / 3;
      if (ring === 4) bond -= k.ringOfFour / 4;
      if (ring === 5) bond -= k.ringOfFive / 5;
      if (ring === 6 && sideways[from]! === 1 && sideways[to]! === 1) bond += k.ringShared / 6;
    }
    total += bond;
    return bond;
  });
  elements.forEach((element, atom) => {
    total -= atomCost(element, pairs[atom]!, k);
    if (element.block === 'p' && element.period > 2 && pairs[atom]! > restingPairs(element)) total -= UNWILLING * Math.max(0, meekPairs(atom) - restingPairs(element));
    if (charges[atom] !== 1) return;
    const isNear = neighbours[atom]!.some((other) => charges[other] === -1);
    const isWilling = isNear && (sideways[atom]! > 1 || neighbours[atom]!.some((other) => charges[other] === -1 && elements[other]!.pull >= element.pull));
    total -= sideways[atom] && isWilling ? k.apartSpread : isNear ? k.apart : k.apart * 2;
  });
  return { total, perBond, charges };
}
