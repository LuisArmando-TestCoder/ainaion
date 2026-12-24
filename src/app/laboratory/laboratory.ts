/** @central The laboratory. `openLaboratory` lays it over any page, reads and writes one hold, and closes cleanly through its signal. The ship opens it from its menu and gives it atoms with `hold.take`. */
import { startFixedStepLoop } from '../../engine/clock/index.ts';
import {
  atomsIn,
  ROCKS,
  ELEMENTS,
  type Element,
  elementOf,
  formulaParts,
  countAtoms,
  gramsOf,
  type Hold,
  isElement,
  isMetal,
  massOf,
  meetingOf,
  mostPairs,
  perKilogram,
  type Record as Names,
  scientific,
  angleBetween,
  neighboursOf,
  type Molecule,
  type Place,
} from '../../engine/matter/index.ts';
import { bindSlides, slideAt } from '../slides.ts';
import { type Bench, createBench } from './bench.ts';
import { type Catalogue, titled } from './catalogue.ts';
import type { Product, Study } from './chemist.ts';
import { type Chemistry } from './chemistry.ts';
import { drawMolecule } from './drawing.ts';
import { createMoleculeView, type MoleculeView } from './molecule-view.ts';
import { LOOK } from './look.ts';
import { LABORATORY, PAGES, type PageName, type Views } from './page.ts';
import { INKS, isDark, paintOf } from './paint.ts';
import { celsiusText, countMarkup, escaped, formulaMarkup, namedFromText, nameMarkup, notationMarkup, powerMarkup, spokenMarkup, TRAIT_WORDS, weightText, whyText } from './wording.ts';

export interface Proof {
  readonly molecules: number;
  readonly middlePercentOff: number;
  readonly ninetyPercentWithin: number;
  readonly points: readonly (readonly number[])[];
  readonly built: readonly (readonly string[])[];
}

export interface LaboratoryParts {
  readonly hold: Hold;
  readonly catalogue: Catalogue;
  readonly openChemistry: (signal: AbortSignal) => Chemistry;
  readonly names: Names;
  readonly notes: ReadonlyMap<string, string>;
  readonly proof: Proof;
  readonly views: Views;
  readonly canMine: boolean;
  readonly onClose: (() => void) | undefined;
}

export interface Laboratory {
  readonly bench: Bench;
  readonly goTo: (page: PageName) => void;
  readonly draw: () => void;
  readonly isReady: Promise<void>;
}

const FULLEST_POWER = 34;
const FIRST_RECIPE = { H: 2, O: 1 } as const;
const TIGHTEST = 620;
const CLEAR_FALL = 100;
const NAME_LENGTHS = { short: 14, long: 30, longest: 60 } as const;

const FOLD = { mainSpan: 5, middleSpan: 4, middleRows: 5, innerRows: 10, innerAcross: 8 } as const;

const placeInTable = ({ group, period, block, number }: Element): string => {
  if (block === 'f' || !group) {
    const along = number - (period === 6 ? 57 : 89);
    const step = along - 1;
    const row = FOLD.innerRows + (period - 6) * 2 + period - 2 + Math.floor(step / FOLD.innerAcross);
    return `--column:${along + 3};--row:${period + 3};--fold-column:${(step % FOLD.innerAcross) * FOLD.mainSpan + 1} / span ${FOLD.mainSpan};--fold-row:${row}`;
  }
  const isMain = group < 3 || group > 12;
  const across = isMain ? (group < 3 ? group - 1 : group - 11) : group - 3;
  const span = isMain ? FOLD.mainSpan : FOLD.middleSpan;
  return `--column:${group};--row:${period};--fold-column:${across * span + 1} / span ${span};--fold-row:${isMain ? period : period + FOLD.middleRows}`;
};

const cell = (element: Element, data: string, isChosen: boolean, amount: string, full: number): string =>
  `<button data-key="${element.symbol}" ${data}${amount ? '' : ' data-none'} aria-pressed="${isChosen}" aria-label="${element.name}" style="${placeInTable(element)};--full:${full.toFixed(1)}%;--fill:${paintOf(element.symbol)}"><b>${element.symbol}</b><small>${amount}</small><i class="line"></i></button>`;

const lengthOf = (name: string): string => Object.entries(NAME_LENGTHS).find(([, most]) => name.length <= most)?.[0] ?? 'endless';
const heading = (name: string, under = ''): string => `<h1 data-length="${lengthOf(name)}">${nameMarkup(name)}</h1>${under ? `<small>${under}</small>` : ''}`;
const listed = (facts: readonly (readonly [string, string])[]): string => `<dl class="facts">${facts.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('')}</dl>`;

function shellRings({ shells, symbol }: Element): string {
  const reach = 22 + shells.length * 11;
  const rings = shells.map((count, shell) => {
    const radius = 26 + shell * 11;
    const isOuter = shell === shells.length - 1;
    const dots = Array.from({ length: count }, (_, index) => {
      const turn = (index / count) * Math.PI * 2 - Math.PI / 2;
      return `<circle cx="${(Math.cos(turn) * radius).toFixed(1)}" cy="${(Math.sin(turn) * radius).toFixed(1)}" r="${isOuter ? 3.4 : 1.7}" fill="${isOuter ? INKS.ember : 'currentColor'}"/>`;
    });
    return `<circle r="${radius}" fill="none" stroke="currentColor" stroke-opacity=".6"/>${dots.join('')}`;
  });
  const paint = paintOf(symbol);
  return `<svg viewBox="${-reach - 6} ${-reach - 6} ${2 * reach + 12} ${2 * reach + 12}" role="img" aria-label="${shells.length} shells holding ${shells.join(', ')} electrons">${rings.join('')}<circle r="19" fill="${paint}"/><text y="6" text-anchor="middle" font-size="17" font-weight="700" fill="${isDark(paint) ? INKS.pale : INKS.deep}">${symbol}</text></svg>`;
}

function leanDrawing(a: Element, b: Element, lean: number): string {
  const shift = lean * 74;
  const ball = (element: Element, x: number, pull: number): string => {
    const paint = paintOf(element.symbol);
    const radius = 20 + element.radii[0]! * 9 + pull * 7;
    return `<circle cx="${x}" cy="46" r="${radius.toFixed(1)}" fill="${paint}"/><text x="${x}" y="52" text-anchor="middle" font-size="17" font-weight="700" fill="${isDark(paint) ? INKS.pale : INKS.deep}">${element.symbol}</text>`;
  };
  return `<svg viewBox="22 0 256 92" role="img" aria-label="The shared pair sits ${Math.abs(lean) < 0.04 ? 'in the middle' : `toward ${lean > 0 ? b.name : a.name}`}"><line x1="60" y1="46" x2="240" y2="46" stroke="currentColor" stroke-width="3"/>${ball(a, 60, -lean)}${ball(b, 240, lean)}<circle cx="${150 + shift - 6}" cy="46" r="6" fill="#fff" stroke="${INKS.deep}"/><circle cx="${150 + shift + 8}" cy="46" r="6" fill="#fff" stroke="${INKS.deep}"/></svg>`;
}

function proofDrawing({ points }: Proof): string {
  const most = 14000;
  const [wide, tall, left, low] = [520, 330, 68, 292];
  const x = (value: number): number => left + (value / most) * (wide - left - 12);
  const y = (value: number): number => low - (value / most) * (low - 14);
  const dots = points.filter(([real]) => real! < most).map(([real, found]) => `<circle cx="${x(real!).toFixed(1)}" cy="${y(found!).toFixed(1)}" r="3.4" fill="${INKS.ember}" fill-opacity=".62"/>`);
  const marks = [0, 4000, 8000, 12000].map((value) => `<text x="${x(value)}" y="${low + 18}" text-anchor="middle">${value.toLocaleString('en')}</text><text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${value ? value.toLocaleString('en') : ''}</text>`);
  return `<svg viewBox="0 0 ${wide} ${tall}" role="img" aria-label="Energy worked out here against energy measured in laboratories. The dots lie along the diagonal."><line x1="${x(0)}" y1="${y(0)}" x2="${x(most)}" y2="${y(most)}" stroke="currentColor"/>${dots.join('')}${marks.join('')}<text x="${wide - 12}" y="${tall - 4}" text-anchor="end">measured, kJ/mol</text><text x="${left + 6}" y="16">worked out here, kJ/mol</text></svg>`;
}

function widestBend(molecule: Molecule, places: readonly Place[]): { readonly atoms: string; readonly degrees: number } | undefined {
  const neighbours = neighboursOf(molecule);
  const middle = neighbours.reduce((best, near, atom) => (near.length > 1 && near.length > (neighbours[best]?.length ?? 1) ? atom : best), -1);
  const near = neighbours[middle];
  if (!near) return undefined;
  const bends = near.flatMap((from, index) => near.slice(index + 1).map((to) => ({ atoms: `${molecule.atoms[from]}–${molecule.atoms[middle]}–${molecule.atoms[to]}`, degrees: angleBetween(places, from, middle, to) })));
  return bends.sort((a, b) => a.degrees - b.degrees)[0];
}

export function openLaboratory(host: HTMLElement, parts: LaboratoryParts, signal: AbortSignal): Laboratory {
  const { hold, catalogue, names, notes, proof, views } = parts;
  const lab = document.createElement('div');
  lab.className = 'lab';
  lab.setAttribute('role', 'dialog');
  lab.setAttribute('aria-label', 'Atom laboratory');
  lab.innerHTML = `<style>${LOOK}</style>${LABORATORY}`;
  host.append(lab);
  signal.addEventListener('abort', () => lab.remove(), { once: true, signal: new AbortController().signal });

  const find = <Found extends HTMLElement>(selector: string): Found => {
    const found = lab.querySelector<Found>(selector);
    if (!found) throw new Error(`The laboratory has no ${selector}.`);
    return found;
  };
  const part = (name: string): HTMLElement => find(`[data-part="${name}"]`);
  const written = new Map<string, string>();
  const write = (name: string, markup: string): void => {
    if (written.get(name) === markup) return;
    const place = part(name);
    const focused = document.activeElement instanceof HTMLElement && place.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
    place.innerHTML = markup;
    written.set(name, markup);
    if (focused) place.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus();
  };
  lab.querySelectorAll<HTMLImageElement>('[data-view]').forEach((image) => (image.src = views[image.dataset.view as PageName]));
  const chemistry = parts.openChemistry(signal);
  const bench = createBench(hold, catalogue, chemistry);
  const pages = part('pages');
  const canvas = find<HTMLCanvasElement>('#molecule-view');
  const isCalm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shown: PageName = 'molecule';
  let about = 'O';
  let pair: readonly [string, string] = ['H', 'O'];
  let says = '';
  let view: MoleculeView | undefined;
  let isStale = true;
  let isStudying = false;
  const meetings = new Map<string, Study>();

  const drawShelf = (): void => {
    const next = catalogue.entries().find(({ places }) => !places);
    if (!next || isStudying) return;
    isStudying = true;
    void chemistry.study(next.molecule).then((study) => {
      isStudying = false;
      catalogue.draw(next.identity, study);
      refresh();
    });
  };
  const simplestOf = (key: string, atoms: readonly string[]): Study | undefined => {
    if (!meetings.has(key) && !isStudying) {
      isStudying = true;
      void chemistry.join(atoms).then((study) => {
        isStudying = false;
        meetings.set(key, study);
        refresh();
      });
    }
    return meetings.get(key);
  };

  const nameOf = (kind: string): string => (isElement(kind) ? elementOf(kind).name : (catalogue.entryOf(kind)?.title ?? kind));
  const nameOfProduct = ({ identity, molecule, name }: Product): string => {
    if (molecule.atoms.length === 1) return `loose ${elementOf(molecule.atoms[0]!).name.toLowerCase()}`;
    const known = names.find(identity);
    if (known) return escaped(known.name);
    return name.from === 'structure' ? nameMarkup(name.text) : formulaMarkup(countAtoms(molecule.atoms));
  };
  const listProducts = (products: readonly Product[]): string => products.map((product) => `${product.each > 1 ? `${product.each} ` : ''}${nameOfProduct(product)}`).join(' + ');

  const showPortions = (): void => {
    write('says', says);
    const spending = bench.spending();
    const rows = bench.ingredients().map(({ kind, portions }) => {
      const wanted = spending[kind]!;
      const have = hold.countOf(kind);
      const paint = isElement(kind) ? paintOf(kind) : INKS.sand;
      return `<div class="portion"><h2><i class="swatch" style="--fill:${paint}"></i>${escaped(nameOf(kind))}</h2><span class="steps"><button data-key="less-${kind}" data-step="-1" data-kind="${kind}" aria-label="Less ${escaped(nameOf(kind))}">−</button><output>${portions}</output><button data-key="more-${kind}" data-step="1" data-kind="${kind}" aria-label="More ${escaped(nameOf(kind))}">+</button></span>${countMarkup(wanted)}${notationMarkup(wanted)}${have < wanted ? `<span class="short">The hold has ${have ? spokenMarkup(have) : 'none'}</span>` : ''}</div>`;
    });
    write('portions', rows.join('') || '<p>Pick atoms from the row below. Each tap drops in one step.</p>');
    write('step', spokenMarkup(10n ** BigInt(bench.power())));
    find<HTMLInputElement>('#lab-power').value = String(bench.power());
    lab.querySelectorAll<HTMLElement>('[data-join]').forEach((button) => button.setAttribute('aria-pressed', String((button.dataset.join === 'whole') === bench.staysWhole())));
    write('join', bench.staysWhole() ? 'Every atom stays in one molecule, if it can.' : 'Atoms settle however they like. Heat pulls them apart.');
    part('heat').hidden = bench.staysWhole();
    write('degrees', `${bench.celsius().toLocaleString('en')} °C`);
    find<HTMLInputElement>('#lab-heat').value = String(bench.celsius());
  };

  const showResult = (): void => {
    const { products, molecule, places, reading, choices } = bench.picture();
    find<HTMLButtonElement>('[data-act="make"]').disabled = !bench.canMake();
    find<HTMLButtonElement>('[data-act="rearrange"]').disabled = choices.count < 2;
    find<HTMLButtonElement>('[data-act="empty"]').disabled = !bench.atoms().length;
    if (!products.length) {
      write('name', bench.atoms().length ? heading('Joining', formulaMarkup(countAtoms(bench.atoms()))) : heading('Nothing joined yet'));
      return write('result', '');
    }
    const [first] = products;
    const isOne = products.length === 1 && first!.each === 1;
    const known = names.find(first!.identity);
    const counts = countAtoms(molecule.atoms);
    const batch = 10n ** BigInt(bench.power());
    const title = isOne ? (molecule.atoms.length === 1 ? 'A lone atom' : titled(known?.name ?? first!.name.text)) : 'A mixture';
    const facts: (readonly [string, string])[] = [];
    if (reading) {
      facts.push(['Holds with', `${Math.round(reading.holds).toLocaleString('en')} kJ/mol`]);
      const bend = isOne ? widestBend(molecule, places) : undefined;
      if (bend) facts.push([`Bend ${bend.atoms}`, `${Math.round(bend.degrees)}°`]);
      if (isOne) facts.push(['Charge leaning', `${reading.dipole.toFixed(2)} D`]);
      facts.push(['This much weighs', weightText(gramsOf(batch, massOf(counts)))]);
      if (reading.traits.includes('fuel')) facts.push(['Burning gives', `${perKilogram(reading.heats.burning ?? 0, counts).toFixed(1)} MJ/kg`]);
    }
    const falls = reading?.settled.length && (reading.heats.settling ?? 0) > CLEAR_FALL ? `<p>Left to itself it would rather be ${listProducts(reading.settled)}.</p>` : '';
    const ash = reading?.burnt.length && reading.traits.includes('fuel') ? `<p>Burns to ${listProducts(reading.burnt)}.</p>` : '';
    const traits = isOne ? (reading?.traits ?? []).map((trait) => `<li><b>${TRAIT_WORDS[trait][0]}.</b> ${TRAIT_WORDS[trait][1]}</li>`).join('') : '';
    const measured = [known?.melts && `melts at ${celsiusText(known.melts)}`, known?.boils && `boils at ${celsiusText(known.boils)}`, known?.ignites && `catches fire at ${celsiusText(known.ignites)}`, known?.warming && known.warming > 1 && `warms the air ${known.warming.toLocaleString('en')} times as much as carbon dioxide`].filter(Boolean).join(', ');
    const source = known?.compound ? ` <a href="https://pubchem.ncbi.nlm.nih.gov/compound/${known.compound}" target="_blank" rel="noopener">PubChem</a>` : '';
    const people = isOne && known && (measured || source) ? `<p>Measured by people: ${measured || 'on record'}.${source}</p>` : '';
    const amount = batch * BigInt(first!.each);
    const naming = isOne && molecule.atoms.length > 1 ? `<br>${namedFromText(first!.name, known?.name)}` : '';
    write('name', heading(title, `${isOne ? formulaMarkup(counts) : listProducts(products)}${choices.count > 1 ? `, arrangement ${choices.chosen + 1} of ${choices.count}` : ''}${naming}`));
    write('result', `<div>${countMarkup(amount)}${notationMarkup(amount)}</div>${listed(facts)}${traits && `<ul class="traits">${traits}</ul>`}${falls}${ash}${people}`);
    if (!view) write('flat', reading ? drawMolecule(molecule, places, escaped(title)) : '');
  };

  const showStrip = (): void => {
    const owned = ELEMENTS.filter(({ symbol }) => hold.countOf(symbol) > 0n).sort((a, b) => Number(hold.countOf(b.symbol) / 1000n - hold.countOf(a.symbol) / 1000n));
    const made = catalogue.entries().filter(({ identity }) => hold.countOf(identity) > 0n);
    const tile = (kind: string, label: string, paint: string): string => `<button data-key="tile-${kind}" data-add="${kind}" aria-label="Add ${escaped(nameOf(kind))}" style="--fill:${paint};--full:100%"><b>${label}</b><small>${powerMarkup(hold.countOf(kind)).replace(/^[\d.]+ × /, '')}</small><i class="line"></i></button>`;
    write('strip', [...owned.map(({ symbol }) => tile(symbol, symbol, paintOf(symbol))), ...made.map(({ identity, molecule }) => tile(identity, formulaMarkup(countAtoms(molecule.atoms)), INKS.sand))].join('') || `<p>${parts.canMine ? 'The hold is empty. Break an asteroid on the Atoms page.' : 'The hold is empty. Fly up and break asteroids, and their atoms land here. Until then, pick atoms on the Atoms page to see what they would make.'}</p>`);
  };

  const showTable = (): void => {
    write('table', ELEMENTS.map((element) => {
      const count = hold.countOf(element.symbol);
      const { power } = scientific(count);
      return cell(element, `data-about="${element.symbol}"`, element.symbol === about, count ? `10<sup>${power}</sup>` : '', count ? Math.max(6, (power / FULLEST_POWER) * 100) : 0);
    }).join(''));
  };
  const showAtom = (): void => {
    const element = elementOf(about);
    const count = hold.countOf(about);
    const outer = element.shells[element.shells.length - 1]!;
    const most = mostPairs(element);
    write('atom', `${heading(element.name)}<button data-add="${about}" data-then="molecule">Add to the molecule</button><button data-meet="${about}">See its pairs</button>`);
    const facts: readonly (readonly [string, string])[] = [
      ['In the hold', weightText(gramsOf(count, element.mass))],
      ['One atom weighs', `${element.mass} u`],
      ['Outer electrons', `${outer}`],
      ['Can share', most ? `up to ${most} pair${most > 1 ? 's' : ''}` : 'nothing'],
      ['Pull on electrons', `${element.guessed.includes('pull') ? 'about ' : ''}${element.pull.toFixed(2)}`],
      ['Radius', `${Math.round(element.radii[0]! * 100)} pm`],
    ];
    write('about', `<p>${escaped(notes.get(about) ?? '')}</p><div>${countMarkup(count)}${notationMarkup(count)}</div>${listed(facts)}${shellRings(element)}`);
  };

  const showStrengths = (): void => {
    const [a, b] = pair;
    write('pairs', ELEMENTS.map((element) => {
      const strength = meetingOf(a, element.symbol)?.strength;
      return cell(element, `data-with="${element.symbol}"`, element.symbol === b, strength === undefined ? '' : `${Math.round(strength)}`, Math.min(100, ((strength ?? 0) / TIGHTEST) * 100));
    }).join(''));
  };
  const showPair = (): void => {
    const [a, b] = pair;
    const [first, second] = [elementOf(a), elementOf(b)];
    const meeting = meetingOf(a, b);
    const simplest = meeting && simplestOf(`${a}-${b}`, meeting.atoms);
    const counts = meeting && countAtoms(meeting.atoms);
    const known = simplest && names.find(simplest.identity);
    const isLump = isMetal(first) && isMetal(second);
    write('meeting', `${heading(a === b ? `${first.name} with itself` : `${first.name} with ${second.name.toLowerCase()}`)}${counts ? `<button data-recipe="${formulaParts(counts).map(([symbol, count]) => `${symbol}:${count}`).join(',')}">Join these atoms</button>` : ''}`);
    const facts = meeting ? `${leanDrawing(first, second, meeting.lean)}${listed([['One bond holds with', `${Math.round(meeting.strength)} kJ/mol`], ['Bond length', `${Math.round(meeting.length * 100)} pm`]])}` : '';
    const made = simplest && counts ? `<div><h2>${nameMarkup(titled(known?.name ?? simplest.name.text))}, ${formulaMarkup(counts)}</h2><p>${namedFromText(simplest.name, known?.name)}</p><p>${isLump ? 'Two metals rarely stop at one molecule: many of them pack into an alloy.' : 'The smallest molecule in which both use every electron they can share.'}</p></div>${drawMolecule(simplest.molecule, simplest.places, escaped(known?.name ?? simplest.name.text))}` : '';
    write('pair', `<p>${whyText(a, b, meeting)}</p>${facts}${made}`);
    write('pairs-note', `Every number is one bond with ${first.name.toLowerCase()}, in kJ/mol. Tap an atom to pair it. Tap the paired atom again to follow it instead.`);
  };

  const showShelf = (): void => {
    const made = catalogue.entries().filter(({ identity }) => hold.countOf(identity) > 0n);
    const named = catalogue.entries().filter(({ known }) => known).length;
    write('shelf-title', made.length ? `${made.length} ${made.length === 1 ? 'molecule' : 'molecules'} made` : 'Nothing made yet');
    write('shelf-note', `${named} of ${names.size.toLocaleString('en')} common names on record found so far. Everything else goes by its scientific name. Pour a molecule back to join it with others, or take it apart to get its atoms back.`);
    write('shelved', made.map(({ identity, molecule, places, title, known, name }) => {
      const count = hold.countOf(identity);
      const counts = countAtoms(molecule.atoms);
      return `<article><div class="picture">${places ? drawMolecule(molecule, places, escaped(title)) : ''}</div><h2>${nameMarkup(title)}, ${formulaMarkup(counts)}</h2>${name ? `<p>${namedFromText(name, known?.name)}</p>` : ''}<div>${countMarkup(count)}${notationMarkup(count)}</div><p>${weightText(gramsOf(count, massOf(counts)))}${known?.boils ? `, boils at ${celsiusText(known.boils)}` : ''}</p><div class="choice"><button data-add="${identity}" data-then="molecule">Pour in</button><button data-apart="${identity}">Take apart</button></div></article>`;
    }).join(''));
    drawShelf();
  };

  const showMethod = (): void => {
    write('proof-title', `Checked against ${proof.molecules.toLocaleString('en')} measured molecules: half are within ${proof.middlePercentOff}%, nine in ten within ${proof.ninetyPercentWithin}%`);
    write('proof', proofDrawing(proof));
    const right = proof.built.filter(([, name]) => name).length;
    write('built-title', `${right} of ${proof.built.length} well-known molecules rebuilt correctly from loose atoms`);
    write('built', proof.built.filter(([, name]) => name).map(([, name]) => `<li>${escaped(titled(name!))}</li>`).join(''));
  };

  const PAGE_DUTIES: Readonly<Record<PageName, readonly (() => void)[]>> = { molecule: [], atoms: [showTable, showAtom], pairs: [showStrengths, showPair], shelf: [showShelf], method: [showMethod] };
  const duties: (() => void)[] = [];
  const show = (): void => {
    if (isStale) duties.splice(0, duties.length, ...PAGE_DUTIES[shown], showResult, showPortions, showStrip);
    isStale = false;
    duties.shift()?.();
  };
  const refresh = (): void => {
    isStale = true;
  };
  const tabs = [...lab.querySelectorAll<HTMLElement>('[data-go]')];
  const slides = bindSlides({ track: pages, names: tabs, isShown: () => !document.activeElement?.matches('input, select'), isCalm }, signal);
  const goTo = (name: PageName): void => slides.turn(PAGES.indexOf(name) - tabs.findIndex((each) => each.getAttribute('aria-current') === 'true'));
  const add = (kind: string): void => {
    says = bench.change(kind, 1) ? '' : 'It is full. Thirty-six atoms is the most one molecule can have here.';
    refresh();
  };
  const make = (): void => {
    const products = bench.make();
    says = products.length ? `Made ${listProducts(products)}, ${spokenMarkup(10n ** BigInt(bench.power()))} of each group. On the shelf.` : '';
    refresh();
  };
  const mine = (): void => {
    const kind = ROCKS.find((each) => each === find<HTMLSelectElement>('#lab-rock').value) ?? 'stone';
    const across = Number(find<HTMLSelectElement>('#lab-size').value);
    hold.take(atomsIn(kind, across / 2));
  };

  const acts: Readonly<Record<string, () => void>> = { make, mine, rearrange: bench.rearrange, empty: bench.empty, close: () => parts.onClose?.() };
  lab.addEventListener(
    'click',
    (event) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>('button') : null;
      if (!button) return;
      const { act, kind, step, add: added, then, join, about: chosen, meet, with: partner, recipe, apart } = button.dataset;
      if (act) acts[act]?.();
      if (kind && step) says = bench.change(kind, Number(step)) ? '' : 'It is full. Thirty-six atoms is the most one molecule can have here.';
      if (added) add(added);
      if (then) goTo('molecule');
      if (join) bench.setRules(join === 'whole', bench.celsius());
      if (chosen) about = chosen;
      if (meet) {
        pair = [meet, meet === 'O' ? 'H' : 'O'];
        goTo('pairs');
      }
      if (partner) pair = partner === pair[1] ? [partner, pair[0]] : [pair[0], partner];
      if (recipe) {
        bench.fill(Object.fromEntries(recipe.split(',').map((each) => [each.split(':')[0]!, Number(each.split(':')[1])])));
        goTo('molecule');
      }
      if (apart) takeApart(apart);
      refresh();
    },
    { signal },
  );
  const takeApart = (identity: string): void => {
    const molecule = catalogue.entryOf(identity)?.molecule;
    const count = hold.countOf(identity);
    if (!molecule || !hold.spend({ [identity]: count })) return;
    hold.addAll(Object.fromEntries(Object.entries(countAtoms(molecule.atoms)).map(([symbol, each]) => [symbol, BigInt(each) * count])));
  };
  find('#lab-power').addEventListener('input', (event) => bench.setPower(Number((event.target as HTMLInputElement).value)), { signal });
  find('#lab-heat').addEventListener('input', (event) => bench.setRules(false, Number((event.target as HTMLInputElement).value)), { signal });
  pages.addEventListener(
    'scroll',
    () => {
      const name = PAGES[slideAt(pages.scrollLeft, pages.clientWidth, PAGES.length)];
      if (!name || name === shown) return;
      shown = name;
      refresh();
    },
    { signal, passive: true },
  );
  const scrollsItself = (place: EventTarget): boolean => place instanceof HTMLElement && place.scrollHeight > place.clientHeight + 1 && getComputedStyle(place).overflowY === 'auto';
  pages.addEventListener('wheel', (event) => {
    if (event.composedPath().some(scrollsItself)) event.stopImmediatePropagation();
  }, { signal, passive: true, capture: true });
  pages.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Element && event.target.closest('canvas, input, select, .strip')) event.stopImmediatePropagation();
  }, { signal, capture: true });

  find('[data-act="close"]').hidden = !parts.onClose;
  lab.toggleAttribute('data-alone', !parts.onClose);
  part('mine').hidden = !parts.canMine;
  bench.watch(refresh);
  const unwatch = hold.watch(refresh);
  signal.addEventListener('abort', unwatch, { once: true, signal: new AbortController().signal });
  bench.fill(FIRST_RECIPE);
  pages.focus({ preventScroll: true });
  const isReady = createMoleculeView(canvas, lab.querySelector<HTMLImageElement>('[data-view="molecule"]')!, bench, isCalm, signal).then(
    (ready) => {
      if (signal.aborted) return ready.release();
      view = ready;
      signal.addEventListener('abort', ready.release, { once: true, signal: new AbortController().signal });
    },
    () => {
      lab.dataset.drawn = 'flat';
      refresh();
    },
  );
  startFixedStepLoop(
    {
      step: () => undefined,
      draw: (_, frameSeconds) => {
        bench.step(frameSeconds);
        show();
        if (pages.scrollLeft < pages.clientWidth) view?.draw(frameSeconds);
      },
    },
    signal,
  );
  return { bench, goTo, isReady, draw: () => view?.draw(1) };
}

