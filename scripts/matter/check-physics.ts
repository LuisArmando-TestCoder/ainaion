import { readFile, writeFile } from 'node:fs/promises';
import { assemble, countAtoms, createRecord, holdingOf, identityOf, type Molecule } from '../../src/engine/matter/index.ts';

interface Measured extends Molecule {
  readonly name: string;
  readonly atomize: number;
}

const PLOTTED = 420;
const FORMULAS = 'H2O CO2 CO CH4 NH3 H2O2 N2 O2 O3 H2S SO2 SO3 HCl NaCl NaOH KBr HNO3 H2SO4 H3PO4 HCN N2O NO2 C2H2 C2H4 C2H6 C3H8 CH4O C2H6O CH2O CH2O2 C2H4O2 CH4N2O C2H3N C6H6 CHCl3 CCl4 SiH4 SiO2 BF3 PCl3 PCl5 SF6 UF6 TiO2 CaO MgCl2 AlCl3 H2CO3 HClO4 N2H4 S8 CS2'.split(' ');

const measured = JSON.parse(await readFile(process.argv[2]!, 'utf8')) as Measured[];
const record = createRecord(await readFile('assets/matter/names.txt', 'utf8'));
const sound = measured.map((molecule) => ({ molecule, found: holdingOf(molecule).total })).filter(({ found, molecule }) => found > 0 && molecule.atomize / molecule.bonds.length > 60);
const shareOff = sound.map(({ molecule, found }) => Math.abs(found - molecule.atomize) / molecule.atomize).sort((a, b) => a - b);
const stride = Math.ceil(sound.length / PLOTTED);
const points = sound.filter((_, index) => index % stride === 0).map(({ molecule, found }) => [Math.round(molecule.atomize), Math.round(found)]);
const listAtoms = (formula: string): string[] => [...formula.matchAll(/([A-Z][a-z]?)(\d*)/g)].flatMap(([, symbol, count]) => Array.from({ length: Number(count || 1) }, () => symbol!));
const built = FORMULAS.map((formula) => {
  const [best] = assemble(listAtoms(formula), { staysWhole: true });
  return { formula, name: record.find(identityOf(best!.molecule))?.name ?? '', atoms: countAtoms(best!.molecule.atoms) };
});
const summary = { molecules: sound.length, middlePercentOff: Number((100 * shareOff[shareOff.length >> 1]!).toFixed(1)), ninetyPercentWithin: Number((100 * shareOff[Math.floor(shareOff.length * 0.9)]!).toFixed(1)), points, built: built.map(({ formula, name }) => [formula, name]) };
await writeFile('assets/matter/check.json', `${JSON.stringify(summary)}\n`);
console.log(summary.molecules, summary.middlePercentOff, summary.ninetyPercentWithin);
console.log(built.map(({ formula, name }) => `${formula}: ${name || '???'}`).join('; '));
