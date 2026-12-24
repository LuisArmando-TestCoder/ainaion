/** @central How the laboratory writes things: counts in groups of three, powers, weights, formulas and plain sentences about two atoms. */
import { digitGroups, elementOf, formulaParts, groupsOfThree, type Counts, type Meeting, scientific, type ScientificName, spoken, type Trait } from '../../engine/matter/index.ts';
import { titled } from './catalogue.ts';

export const escaped = (text: string): string => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);
const RAISED = /\^\{([\d,]+)\}|(?<=\bN'?)(\d+)(?=[,-])/g;
export const nameMarkup = (name: string): string => escaped(name).replace(RAISED, (_, joints?: string, locant?: string) => `<sup>${joints ?? locant}</sup>`);

const NAMED_FROM: Readonly<Record<ScientificName['from'], string>> = {
  structure: 'Scientific name, worked out from its structure',
  composition: 'Scientific name from its composition: what is inside, not how it is joined',
};
export const namedFromText = ({ text, from }: ScientificName, common: string | undefined): string => (common?.toLowerCase() === text.toLowerCase() || common === undefined ? `${NAMED_FROM[from]}.` : `${NAMED_FROM[from]}: <b>${nameMarkup(text)}</b>.`);
const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export function countMarkup(count: bigint): string {
  const groups = digitGroups(count).map(({ digits, prefix }) => `<span class="${/^0+$/.test(digits) && count > 0n ? 'zeros' : ''}"><b>${digits}</b><i>${prefix || 'ones'}</i></span>`);
  return `<span class="digits" aria-label="${count}">${groups.join('')}</span>`;
}

export function powerMarkup(count: bigint): string {
  const { lead, power } = scientific(count);
  return `${lead} × 10<sup>${power}</sup>`;
}

function groupsText(count: bigint): string {
  const groups = groupsOfThree(count);
  const isRound = count > 0n && count % 10n ** BigInt(groups * 3) === 0n;
  return isRound && groups ? plural(groups, 'group of three zeros', 'groups of three zeros') : plural(groups + 1, 'group of digits', 'groups of digits');
}

export const notationMarkup = (count: bigint): string => `<span class="notes"><span>${groupsText(count)}</span><span>${powerMarkup(count)}</span></span>`;
export const spokenMarkup = (count: bigint): string => spoken(count).replace(/\^(\d+)/, '<sup>$1</sup>');
export const formulaMarkup = (counts: Counts): string => formulaParts(counts).map(([symbol, count]) => `${symbol}${count > 1 ? `<sub>${count}</sub>` : ''}`).join('');

const WEIGHTS = [
  [1e15, 'billion tonnes'],
  [1e12, 'million tonnes'],
  [1e6, 'tonnes'],
  [1e3, 'kg'],
  [1, 'g'],
  [1e-3, 'mg'],
  [1e-6, 'micrograms'],
  [1e-9, 'nanograms'],
  [1e-12, 'picograms'],
  [1e-15, 'femtograms'],
  [1e-18, 'attograms'],
  [1e-21, 'zeptograms'],
  [1e-24, 'yoctograms'],
] as const;

export function weightText(grams: number): string {
  if (!(grams > 0)) return 'nothing';
  const [size, unit] = WEIGHTS.find(([each]) => grams >= each) ?? WEIGHTS[WEIGHTS.length - 1]!;
  return `${Number((grams / size).toPrecision(3)).toLocaleString('en')} ${unit}`;
}

export const celsiusText = (kelvin: number): string => `${Math.round(kelvin - 273.15)} °C`;

export const TRAIT_WORDS: Readonly<Record<Trait, readonly [name: string, why: string]>> = {
  fuel: ['Fuel', 'Gives heat when it burns in oxygen.'],
  bursts: ['Bursts', 'Holds more energy than what it can fall into.'],
  feedsFire: ['Feeds fire', 'Has oxygen held loosely enough to give away.'],
  mixesWithWater: ['Mixes with water', 'Its charge leans, and water leans back.'],
  openBond: ['Restless', 'An electron is left without a partner and grabs the next atom it meets.'],
  salt: ['Salt', 'One atom all but takes an electron. Many together stack into a crystal.'],
  metal: ['Metal', 'Its electrons wander. Many together pack into a lump of metal.'],
  decays: ['Radioactive', 'Holds a nucleus that falls apart by itself.'],
};

export function whyText(a: string, b: string, meeting: Meeting | undefined): string {
  const [first, second] = [elementOf(a), elementOf(b)];
  if (!meeting) {
    const closed = [first, second].filter(({ group, symbol }) => group === 18 || symbol === 'He').map(({ name }) => name);
    return `${titled([...new Set(closed)].join(' and '))} has a full outer shell. It has nothing to share and nothing to gain, so no bond forms.`;
  }
  const lean = Math.abs(meeting.lean);
  const [giver, taker] = meeting.lean > 0 ? [first, second] : [second, first];
  if (a === b || lean < 0.04) return `Both pull on electrons equally hard, so the pair they share stays in the middle.`;
  const share = Math.round(lean * 100);
  if (lean >= 0.6) return `${taker.name} pulls far harder than ${giver.name.toLowerCase()} and all but takes the electron, about ${share}% of it. What holds them is charge against charge, as in a salt.`;
  return `${taker.name} pulls harder than ${giver.name.toLowerCase()}, so the pair they share sits about ${share}% of an electron toward it. That end turns negative, the other positive.`;
}
