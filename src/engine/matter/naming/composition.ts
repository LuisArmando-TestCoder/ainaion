/** @central Names from composition alone: what the compound is made of and in what numbers. They fit every compound and say nothing of how its atoms are joined. */
import { type Element, elementOf } from '../elements.ts';
import { type Counts } from '../molecule.ts';
import { several } from './words.ts';

const ENDING_IDE: Readonly<Record<string, string>> = {
  H: 'hydride', He: 'helide', C: 'carbide', N: 'nitride', O: 'oxide', P: 'phosphide', S: 'sulfide', Fe: 'ferride', Cu: 'cupride', Ag: 'argentide', Au: 'auride', Sn: 'stannide', Pb: 'plumbide', Sb: 'antimonide', Bi: 'bismuthide', As: 'arsenide', Hg: 'mercuride', Zn: 'zincide', Ni: 'nickelide', Co: 'cobaltide', Mn: 'manganide', W: 'tungstide',
};

export const ideOf = ({ symbol, english }: Element): string => ENDING_IDE[symbol] ?? `${english.toLowerCase().replace(/(ium|um|ine|on|en|ese)$/, '')}ide`;

const NOBLE = 18;
const HALOGEN = 17;
const SCANDIUM_GROUP = 3;
const BELOW_THE_CHALCOGENS = 1550;
const BELOW_FLUORINE = 1698;

function sequenceOf({ symbol, group, block, period, number }: Element): number {
  if (symbol === 'H') return BELOW_THE_CHALCOGENS;
  if (symbol === 'O') return BELOW_FLUORINE - 6 + 0.5;
  if (group === NOBLE || symbol === 'He') return -period;
  const column = block === 'f' || !group ? SCANDIUM_GROUP : group;
  return column * 100 - period * 5 - (block === 'f' ? (number % 32) / 32 : 0);
}

const HALOGENS_AND_CHALCOGENS = ['F', 'Cl', 'Br', 'I', 'At', 'O', 'S', 'Se', 'Te', 'Po'];
const byName = (a: Element, b: Element): number => Number(a.symbol === 'H') - Number(b.symbol === 'H') || a.english.localeCompare(b.english);

function divided(elements: readonly Element[], giving: readonly string[]): readonly [positive: readonly Element[], negative: readonly Element[]] {
  const ranked = [...elements].sort((a, b) => sequenceOf(b) - sequenceOf(a));
  if (ranked.length === 2) return [[ranked[1]!], [ranked[0]!]];
  const isNegative = (element: Element): boolean => element !== ranked[ranked.length - 1] && HALOGENS_AND_CHALCOGENS.includes(element.symbol) && !giving.includes(element.symbol);
  const negative = ranked.some(isNegative) ? ranked.filter(isNegative) : ranked.slice(0, 1);
  return [ranked.filter((element) => !negative.includes(element)), negative];
}

export function compositionName(counts: Counts, giving: readonly string[] = []): string {
  const elements = Object.keys(counts).map(elementOf);
  const word = ({ symbol, english }: Element): string => `${several(counts[symbol]!)}${english.toLowerCase()}`;
  if (elements.length === 1) return word(elements[0]!);
  const [positive, negative] = divided(elements, giving);
  const isPair = elements.length === 2 && positive[0]!.symbol !== 'H';
  const ide = (element: Element): string => {
    if (isPair && counts[element.symbol] === 1 && (element.symbol === 'O' || element.group === HALOGEN)) return element.symbol === 'O' ? 'monoxide' : `mono${ideOf(element)}`;
    return `${several(counts[element.symbol]!)}${ideOf(element)}`;
  };
  return [...[...positive].sort(byName).map(word), ...[...negative].sort((a, b) => ideOf(a).localeCompare(ideOf(b))).map(ide)].join(' ');
}

