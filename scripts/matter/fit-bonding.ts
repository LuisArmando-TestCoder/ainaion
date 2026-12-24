import { readFile, writeFile } from 'node:fs/promises';
import { type BondingConstants, BONDING, createPairTable, holdingOf, IMPOSSIBLE } from '../../src/engine/matter/bonding.ts';
import { elementOf } from '../../src/engine/matter/elements.ts';
import { restingPairs } from '../../src/engine/matter/valence.ts';
import type { Molecule } from '../../src/engine/matter/molecule.ts';

export interface Measured extends Molecule {
  readonly name: string;
  readonly atomize: number;
  readonly source: string;
}

const LOOSEST_ERROR = 25;
const ROUNDS = 40;
const EVERY_LARGE_ONE = 5;
const NUDGE = 1e-3;
const EVERYDAY_WEIGHT = 16;
const PRIOR_WEIGHT = 40;
const BROKEN_WEIGHT = 0.25;

const measured = JSON.parse(await readFile(process.argv[2]!, 'utf8')) as Measured[];
const isSound = ({ atomize, bonds }: Measured): boolean => atomize / bonds.length > 60 && atomize / bonds.length < 1100;
const isTelling = ({ atoms }: Measured, index: number): boolean => atoms.filter((symbol) => symbol !== 'H').length <= 3 || !atoms.includes('C') || index % EVERY_LARGE_ONE === 0;
const possible = measured.filter((molecule, index) => isSound(molecule) && isTelling(molecule, index) && holdingOf(molecule).total > IMPOSSIBLE);
const isEveryday = (atoms: readonly string[]): boolean => atoms.length <= 5 && atoms.every((symbol) => ['H', 'C', 'N', 'O', 'F', 'S', 'Cl'].includes(symbol));
const isHeldOut = ({ atoms }: Measured, index: number): boolean => !isEveryday(atoms) && index % 5 === 0;
const learned = possible.filter((molecule, index) => !isHeldOut(molecule, index));
const heldOut = possible.filter(isHeldOut);

const commonness = new Map<string, number>();
for (const { atoms } of learned) for (const symbol of new Set(atoms)) commonness.set(symbol, (commonness.get(symbol) ?? 0) + 1);
const isWhole = ({ atoms, bonds }: Measured): boolean => atoms.every((symbol, atom) => bonds.reduce((sum, [from, to, pairs]) => sum + (from === atom || to === atom ? pairs : 0), 0) >= restingPairs(elementOf(symbol)) || elementOf(symbol).block === 'd');
const weightOf = (molecule: Measured): number => {
  const { atoms } = molecule;
  return  Math.min(1, Math.sqrt(80 / Math.min(...atoms.map((symbol) => commonness.get(symbol) ?? 1)))) * (atoms.length < 6 ? 1.6 : 1) * (isEveryday(atoms) ? EVERYDAY_WEIGHT : 1) * (isWhole(molecule) ? 1 : BROKEN_WEIGHT);
};

const names = Object.keys(BONDING) as (keyof BondingConstants)[];
const unpack = (values: readonly number[]): BondingConstants => Object.fromEntries(names.map((name, index) => [name, Math.exp(values[index]!)])) as BondingConstants;
const errorsPerBond = (set: readonly Measured[], constants: BondingConstants): number[] => {
  const table = createPairTable(constants);
  return set.map((molecule) => (holdingOf(molecule, constants, table).total - molecule.atomize) / molecule.bonds.length);
};
const tamed = (errors: readonly number[]): number[] => errors.map((error, index) => Math.sign(error) * Math.sqrt(2 * LOOSEST_ERROR ** 2 * (Math.sqrt(1 + (error / LOOSEST_ERROR) ** 2) - 1)) * weightOf(learned[index]!));
const costOf = (residuals: readonly number[]): number => residuals.reduce((sum, value) => sum + value * value, 0);

function solve(matrix: number[][], right: number[]): number[] {
  const size = right.length;
  const rows = matrix.map((row, index) => [...row, right[index]!]);
  for (let column = 0; column < size; column++) {
    const pivot = rows.reduce((best, row, index) => (index >= column && Math.abs(row[column]!) > Math.abs(rows[best]![column]!) ? index : best), column);
    [rows[column], rows[pivot]] = [rows[pivot]!, rows[column]!];
    for (let row = 0; row < size; row++) {
      if (row === column) continue;
      const factor = rows[row]![column]! / rows[column]![column]!;
      for (let cell = column; cell <= size; cell++) rows[row]![cell]! -= factor * rows[column]![cell]!;
    }
  }
  return rows.map((row, index) => row[size]! / row[index]!);
}

let values = names.map((name) => Math.log(BONDING[name]));
const start = values;
const residualsAt = (at: readonly number[]): number[] => [...tamed(errorsPerBond(learned, unpack(at))), ...at.map((value, index) => PRIOR_WEIGHT * (value - start[index]!))];
let residuals = residualsAt(values);
let damping = 1e-2;
for (let round = 0; round < ROUNDS; round++) {
  const slopes = values.map((value, index) => {
    const step = NUDGE;
    const moved = residualsAt(values.with(index, value + step));
    return moved.map((residual, row) => (residual - residuals[row]!) / step);
  });
  const normal = slopes.map((a) => slopes.map((b) => a.reduce((sum, value, row) => sum + value * b[row]!, 0)));
  const downhill = slopes.map((slope) => -slope.reduce((sum, value, row) => sum + value * residuals[row]!, 0));
  let hasImproved = false;
  for (let attempt = 0; attempt < 8 && !hasImproved; attempt++) {
    const change = solve(normal.map((row, i) => row.map((value, j) => (i === j ? value * (1 + damping) + 1e-3 : value))), downhill);
    const moved = values.map((value, index) => value + Math.max(-0.7, Math.min(0.7, change[index]!)));
    const next = residualsAt(moved);
    if (next.every(Number.isFinite) && costOf(next) < costOf(residuals)) {
      values = moved;
      residuals = next;
      damping /= 4;
      hasImproved = true;
    } else damping *= 5;
  }
  if (!hasImproved) break;
}

const fitted = Object.fromEntries(names.map((name, index) => [name, Number(Math.exp(values[index]!).toPrecision(5))])) as BondingConstants;
const summary = (set: readonly Measured[]): string => {
  const off = errorsPerBond(set, fitted).map(Math.abs).sort((a, b) => a - b);
  return `${set.length} molecules, middle error ${off[off.length >> 1]!.toFixed(1)} and mean ${(off.reduce((a, b) => a + b, 0) / off.length).toFixed(1)} kJ/mol per bond`;
};
console.log(`left out as unsound: ${measured.length - possible.length}`);
console.log(`learned from ${summary(learned)}`);
console.log(`held out ${summary(heldOut)}`);
console.log(fitted);
const worst = possible.map((molecule) => ({ molecule, off: errorsPerBond([molecule], fitted)[0]! })).sort((a, b) => Math.abs(b.off) - Math.abs(a.off));
if (process.argv.includes('--worst')) for (const { molecule, off } of worst.slice(0, 60)) console.log(off.toFixed(0), molecule.name, molecule.atomize, molecule.atoms.join(''));
const small = possible.filter(({ atoms }) => atoms.length < 5);
if (process.argv.includes('--worst')) console.log(small.map((molecule) => `${molecule.name} ${molecule.atomize}→${holdingOf(molecule, fitted, createPairTable(fitted)).total.toFixed(0)}`).join('; '));
if (process.argv.includes('--write')) await writeFile('assets/matter/bonding.json', `${JSON.stringify(fitted, null, 2)}\n`);
