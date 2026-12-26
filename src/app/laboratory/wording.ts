/** @central How the laboratory writes things: counts in groups of three, powers, weights, formulas and plain sentences about two atoms. */
import { digitGroups, elementOf, formulaParts, groupsOfThree, type Counts, type Meeting, scientific, type ScientificName, spoken, type Trait } from '../../engine/matter/index.ts';

export const escaped = (text: string): string => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);
const RAISED = /\^\{([\d,]+)\}|(?<=\bN'?)(\d+)(?=[,-])/g;
export const nameMarkup = (name: string): string => escaped(name).replace(RAISED, (_, joints?: string, locant?: string) => `<sup>${joints ?? locant}</sup>`);

const NAMED_FROM: Readonly<Record<ScientificName['from'], string>> = {
  structure: 'Nomine scientific',
  composition: 'Nominate solmente per su composition',
};
export const namedFromText = ({ text, from }: ScientificName, common: string | undefined): string => (common === undefined || common.toLowerCase() === text.toLowerCase() ? NAMED_FROM[from] : `${NAMED_FROM[from]}: <b>${nameMarkup(text)}</b>`);
const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export function countMarkup(count: bigint): string {
  const groups = digitGroups(count).map(({ digits, prefix }) => `<span class="${/^0+$/.test(digits) && count > 0n ? 'zeros' : ''}"><b>${digits}</b><i>${prefix || 'unitates'}</i></span>`);
  return `<span class="digits" aria-label="${count}">${groups.join('')}</span>`;
}

export function powerMarkup(count: bigint): string {
  const { lead, power } = scientific(count);
  return `${lead} × 10<sup>${power}</sup>`;
}

function groupsText(count: bigint): string {
  const groups = groupsOfThree(count);
  const isRound = count > 0n && count % 10n ** BigInt(groups * 3) === 0n;
  return isRound && groups ? plural(groups, 'gruppo de tres zeros', 'gruppos de tres zeros') : plural(groups + 1, 'gruppo de cifras', 'gruppos de cifras');
}

export const notationMarkup = (count: bigint): string => `<span class="notes"><span>${groupsText(count)}</span><span>${powerMarkup(count)}</span></span>`;
export const spokenMarkup = (count: bigint): string => spoken(count).replace(/\^(\d+)/, '<sup>$1</sup>');
export const formulaMarkup = (counts: Counts): string => formulaParts(counts).map(([symbol, count]) => `${symbol}${count > 1 ? `<sub>${count}</sub>` : ''}`).join('');

const WEIGHTS = [
  [1e15, 'milliardos de tonnas'],
  [1e12, 'milliones de tonnas'],
  [1e6, 'tonnas'],
  [1e3, 'kg'],
  [1, 'g'],
  [1e-3, 'mg'],
  [1e-6, 'microgrammas'],
  [1e-9, 'nanogrammas'],
  [1e-12, 'picogrammas'],
  [1e-15, 'femtogrammas'],
  [1e-18, 'attogrammas'],
  [1e-21, 'zeptogrammas'],
  [1e-24, 'yoctogrammas'],
] as const;

export function weightText(grams: number): string {
  if (!(grams > 0)) return 'nihil';
  const [size, unit] = WEIGHTS.find(([each]) => grams >= each) ?? WEIGHTS[WEIGHTS.length - 1]!;
  return `${Number((grams / size).toPrecision(3)).toLocaleString('en')} ${unit}`;
}

export const celsiusText = (kelvin: number): string => `${Math.round(kelvin - 273.15)} °C`;

export const TRAIT_WORDS: Readonly<Record<Trait, readonly [name: string, why: string]>> = {
  fuel: ['Combustibile', 'Da calor quando illo arde in oxygeno.'],
  bursts: ['Explosive', 'Contine plus energia que le forma in le qual illo pote cader.'],
  feedsFire: ['Nutri le foco', 'Ha oxygeno satis libere pro dar lo a alteres.'],
  mixesWithWater: ['Se misce con aqua', 'Su carga se inclina, e le aqua se inclina verso illo.'],
  openBond: ['Inquiete', 'Un electron resta sin companion e prende le proxime atomo que illo incontra.'],
  salt: ['Sal', 'Un atomo prende quasi tote un electron. Multes insimul forma un crystallo.'],
  metal: ['Metallo', 'Su electrones erra. Multes insimul forma un pecia de metallo.'],
  decays: ['Radioactive', 'Contine un nucleo que se disintegra per se mesme.'],
};

export function whyText(a: string, b: string, meeting: Meeting | undefined): string {
  const [first, second] = [elementOf(a), elementOf(b)];
  if (!meeting) {
    const closed = [first, second].filter(({ group, symbol }) => group === 18 || symbol === 'He').map(({ name }) => name);
    return `${[...new Set(closed)].join(' e ')} ha un strato exterior complete. Il ha nihil a compartir, dunque nulle ligamine.`;
  }
  const lean = Math.abs(meeting.lean);
  const [giver, taker] = meeting.lean > 0 ? [first, second] : [second, first];
  if (a === b || lean < 0.04) return 'Ambes attrahe con le mesme fortia. Le par compartite resta in le medio.';
  const share = Math.round(lean * 100);
  if (lean >= 0.6) return `${taker.name} prende quasi tote le electron, circa ${share}% de illo. Le carga los tene insimul, como in un sal.`;
  return `${taker.name} attrahe plus forte que ${giver.name.toLowerCase()}. Circa ${share}% de un electron se inclina verso illo, e su extremitate deveni negative.`;
}
