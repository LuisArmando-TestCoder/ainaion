/** @central The word parts of systematic names: counting prefixes, chain stems, element prefixes and the order in which parts are cited. */
export class CannotName extends Error {}

const UNITS = ['', 'hen', 'do', 'tri', 'tetra', 'penta', 'hexa', 'hepta', 'octa', 'nona'] as const;
const SMALL = ['', 'mono', 'di', 'tri', 'tetra', 'penta', 'hexa', 'hepta', 'octa', 'nona', 'deca', 'undeca'] as const;
const TENS = ['', 'deca', 'cosa', 'triaconta', 'tetraconta', 'pentaconta', 'hexaconta', 'heptaconta', 'octaconta', 'nonaconta'] as const;
const LARGEST = 99;

export function counted(count: number): string {
  if (count > LARGEST) throw new CannotName('Too many to count in words.');
  if (count < SMALL.length) return SMALL[count]!;
  const [tens, unit] = [Math.floor(count / 10), count % 10];
  if (tens === 2) return unit < 2 ? ['icosa', 'henicosa'][unit]! : `${UNITS[unit]}cosa`;
  return `${UNITS[unit]}${TENS[tens]}`;
}

export const several = (count: number): string => (count > 1 ? counted(count) : '');
const groupWord = (count: number): string => ({ 1: '', 2: 'bis', 3: 'tris' })[count] ?? `${counted(count)}kis`;

const SHORT_STEMS = ['', 'meth', 'eth', 'prop', 'but'] as const;
export const chainStem = (length: number): string => SHORT_STEMS[length] ?? counted(length).slice(0, -1);

export const REPLACING: Readonly<Record<string, string>> = { O: 'oxa', S: 'thia', Se: 'selena', Te: 'tellura', N: 'aza', P: 'phospha', As: 'arsa', Sb: 'stiba', Bi: 'bisma', Si: 'sila', Ge: 'germa', Sn: 'stanna', Pb: 'plumba', B: 'bora', Al: 'alumina', Ga: 'galla', In: 'indiga', Tl: 'thalla' };
export const RING_ORDER = Object.keys(REPLACING);
export const PARENT_ORDER: readonly string[] = ['N', 'P', 'As', 'Sb', 'Bi', 'Si', 'Ge', 'Sn', 'Pb', 'B', 'Al', 'Ga', 'In', 'Tl', 'O', 'S', 'Se', 'Te', 'C'];
export const HYDRIDES: Readonly<Record<string, string>> = { N: 'azane', P: 'phosphane', As: 'arsane', Sb: 'stibane', Bi: 'bismuthane', Si: 'silane', Ge: 'germane', Sn: 'stannane', Pb: 'plumbane', B: 'borane', Al: 'alumane', Ga: 'gallane', In: 'indigane', Tl: 'thallane', O: 'oxidane', S: 'sulfane', Se: 'selane', Te: 'tellane' };

const OPENING = '([{';
const CLOSING = ')]}';

export function bracketed(text: string): string {
  let [depth, deepest] = [0, 0];
  for (const letter of text) {
    if (OPENING.includes(letter)) deepest = Math.max(deepest, ++depth);
    if (CLOSING.includes(letter)) depth--;
  }
  const kind = deepest % OPENING.length;
  return `${OPENING[kind]}${text}${CLOSING[kind]}`;
}

export interface Prefix {
  readonly text: string;
  readonly isCompound: boolean;
}

export type Locant = number | string;
export interface Placed extends Prefix {
  readonly at: Locant;
}

const lettersOf = (text: string): string => text.replace(/^tert-/, '').replace(/[^a-z]/gi, '').toLowerCase();
const rankOf = (at: Locant): number => (typeof at === 'number' ? at : -1);
export const byLocant = (a: Locant, b: Locant): number => rankOf(a) - rankOf(b) || String(a).localeCompare(String(b));

export interface Cited extends Prefix {
  readonly at: readonly Locant[];
}

export function inCitedOrder(placed: readonly Placed[]): readonly Cited[] {
  const groups = new Map<string, { prefix: Placed; at: Locant[] }>();
  for (const prefix of placed) {
    const group = groups.get(prefix.text) ?? { prefix, at: [] };
    group.at.push(prefix.at);
    groups.set(prefix.text, group);
  }
  return [...groups.values()].map(({ prefix, at }) => ({ text: prefix.text, isCompound: prefix.isCompound, at: at.sort(byLocant) })).sort((a, b) => (lettersOf(a.text) < lettersOf(b.text) ? -1 : lettersOf(a.text) > lettersOf(b.text) ? 1 : byLocant(a.at[0]!, b.at[0]!)));
}

export function citedText(cited: readonly Cited[], isPlain: boolean): string {
  let text = '';
  for (const { text: name, isCompound, at } of cited) {
    const needsBrackets = isCompound || (at.length > 1 && /^(sulf|sel|tell)an/.test(name)) || (isPlain && text !== '' && at.length === 1 && !/^(fluor|chlor|brom|iod|cyan)o$/.test(name));
    const word = needsBrackets ? `${groupWord(at.length)}${bracketed(name)}` : `${several(at.length)}${at.length > 1 && name.startsWith('tert-') ? '-' : ''}${name}`;
    text += isPlain ? word : `${text ? '-' : ''}${at.join(',')}-${word}`;
  }
  return text;
}

export function joined(stem: string, ending: string): string {
  return stem.endsWith('e') && /^[aeiouy]/.test(ending) ? `${stem.slice(0, -1)}${ending}` : `${stem}${ending}`;
}

export function compareLists(a: readonly number[], b: readonly number[]): number {
  for (let index = 0; index < Math.min(a.length, b.length); index++) if (a[index] !== b[index]) return a[index]! - b[index]!;
  return a.length - b.length;
}
