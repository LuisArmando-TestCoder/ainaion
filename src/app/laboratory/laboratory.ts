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
  type Counts,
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
import { bindSlides, type Leaf, leafAt, slideAt, slidesIn } from '../slides.ts';
import { bindAtomPicker, isPicking, pickerShape, pickerSlides } from './atom-picker.ts';
import { type Bench, createBench } from './bench.ts';
import { type Catalogue, titled } from './catalogue.ts';
import type { Product, Study } from './chemist.ts';
import { type Chemistry } from './chemistry.ts';
import { drawMolecule } from './drawing.ts';
import { createMoleculeView, type MoleculeView } from './molecule-view.ts';
import { layPage, type PageRoom, roomFor } from './leaves.ts';
import { LOOK } from './look.ts';
import { LABORATORY, PAGES, type PageName } from './page.ts';
import { INKS, isDark, paintOf } from './paint.ts';
import type { Sized } from './pour.ts';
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
  readonly world: GPUDevice | undefined;
  readonly canMine: boolean;
  readonly onClose: (() => void) | undefined;
}

interface Tile extends Sized {
  readonly markup: string;
}

export interface Laboratory {
  readonly bench: Bench;
  readonly goTo: (page: PageName) => void;
  readonly mirror: (world: GPUTexture) => void;
  readonly draw: () => void;
  readonly isReady: Promise<void>;
}

const FULLEST_POWER = 34;
const FIRST_RECIPE = { H: 2, O: 1 } as const;
const TIGHTEST = 620;
const CLEAR_FALL = 100;
const NAME_LENGTHS = { short: 14, long: 30, longest: 60 } as const;

const NAMES_PER_PIECE = 14;

const BLOCKS = [['main', 8], ['middle', 10], ['inner', 8]] as const;
type Block = (typeof BLOCKS)[number][0];
const INNER_ACROSS = 8;

const blockOf = ({ group, block }: Element): Block => (block === 'f' || !group ? 'inner' : group < 3 || group > 12 ? 'main' : 'middle');

const placeInTable = (element: Element): string => {
  const { group, period, number } = element;
  const style = (column: number, row: number, ownColumn: number, ownRow: number): string => `--column-whole:${column};--row-whole:${row};--column-own:${ownColumn};--row-own:${ownRow}`;
  const along = number - (period === 6 ? 57 : 89);
  if (blockOf(element) === 'inner') return style(along + 3, period + 3, (along % INNER_ACROSS) + 1, (period - 6) * 2 + Math.floor(along / INNER_ACROSS) + 1);
  if (blockOf(element) === 'middle') return style(group!, period, group! - 2, period - 3);
  return style(group!, period, group! < 3 ? group! : group! - 10, period);
};

const cell = (element: Element, data: string, isChosen: boolean, amount: string, full: number): string =>
  `<button data-key="${element.symbol}" ${data}${amount ? '' : ' data-none'} aria-pressed="${isChosen}" aria-label="${element.name}" style="${placeInTable(element)};--full:${full.toFixed(1)}%;--fill:${paintOf(element.symbol)}"><b>${element.symbol}</b><small>${amount}</small><i class="line"></i></button>`;
const tableOf = (cellOf: (element: Element) => string): readonly string[] => BLOCKS.map(([block, across]) => `<div class="piece block" style="--across:${across}">${ELEMENTS.filter((element) => blockOf(element) === block).map(cellOf).join('')}</div>`);

const piece = (markup: string, lane = '', kind = ''): string => (markup ? `<div class="piece ${kind}"${lane && ` data-lane="${lane}"`}>${markup}</div>` : '');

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
  const [wide, tall, left, low] = [390, 330, 68, 288];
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
  const { hold, catalogue, names, notes, proof } = parts;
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
  const written = new Map<string, readonly string[]>();
  const unlaid = new Set<PageName>(PAGES);
  const lengths = new Map<PageName, number>(PAGES.map((name) => [name, 1]));
  let room: PageRoom | undefined;
  const keepingFocus = (place: HTMLElement, change: () => void): void => {
    const focused = document.activeElement instanceof HTMLElement && place.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
    change();
    const page = place.closest<HTMLElement>('[data-page]')?.dataset.page;
    if (page) unlaid.add(page as PageName);
    if (focused) place.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  };
  const write = (name: string, markup: string): void => {
    if (written.get(name)?.[0] === markup) return;
    written.set(name, [markup]);
    const place = part(name);
    keepingFocus(place, () => (place.innerHTML = markup));
  };
  const writeEach = (name: string, elements: readonly string[]): void => {
    const next = elements.filter(Boolean);
    const last = written.get(name) ?? [];
    if (next.length === last.length && next.every((markup, index) => markup === last[index])) return;
    written.set(name, next);
    const place = part(name);
    keepingFocus(place, () => {
      while (place.children.length > next.length) place.lastElementChild!.remove();
      next.forEach((markup, index) => {
        const child = place.children[index];
        if (!child) place.insertAdjacentHTML('beforeend', markup);
        else if (markup !== last[index]) child.outerHTML = markup;
      });
    });
  };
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
      return `<div class="piece portion" data-lane="recipe"><h2><i class="swatch" style="--fill:${paint}"></i>${escaped(nameOf(kind))}</h2><span class="steps"><button data-key="less-${kind}" data-step="-1" data-kind="${kind}" aria-label="Less ${escaped(nameOf(kind))}">−</button><output>${portions}</output><button data-key="more-${kind}" data-step="1" data-kind="${kind}" aria-label="More ${escaped(nameOf(kind))}">+</button></span>${countMarkup(wanted)}${notationMarkup(wanted)}${have < wanted ? `<span class="short">The hold has ${have ? spokenMarkup(have) : 'none'}</span>` : ''}</div>`;
    });
    writeEach('portions', rows.length ? rows : [piece('Pick atoms from the row below. Each tap drops in one step.', 'recipe')]);
    write('step', spokenMarkup(10n ** BigInt(bench.power())));
    find<HTMLInputElement>('#lab-power').value = String(bench.power());
    lab.querySelectorAll<HTMLElement>('[data-join]').forEach((button) => button.setAttribute('aria-pressed', String((button.dataset.join === 'whole') === bench.staysWhole())));
    write('join', bench.staysWhole() ? 'Every atom stays in one molecule, if it can.' : 'Atoms settle however they like. Heat pulls them apart.');
    if (part('heat').hidden !== bench.staysWhole()) unlaid.add('molecule');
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
      return writeEach('result', []);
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
    const falls = reading?.settled.length && (reading.heats.settling ?? 0) > CLEAR_FALL ? `Left to itself it would rather be ${listProducts(reading.settled)}.` : '';
    const ash = reading?.burnt.length && reading.traits.includes('fuel') ? `Burns to ${listProducts(reading.burnt)}.` : '';
    const traits = isOne ? (reading?.traits ?? []).map((trait) => piece(`<b>${TRAIT_WORDS[trait][0]}.</b> ${TRAIT_WORDS[trait][1]}`, 'made')) : [];
    const measured = [known?.melts && `melts at ${celsiusText(known.melts)}`, known?.boils && `boils at ${celsiusText(known.boils)}`, known?.ignites && `catches fire at ${celsiusText(known.ignites)}`, known?.warming && known.warming > 1 && `warms the air ${known.warming.toLocaleString('en')} times as much as carbon dioxide`].filter(Boolean).join(', ');
    const source = known?.compound ? ` <a href="https://pubchem.ncbi.nlm.nih.gov/compound/${known.compound}" target="_blank" rel="noopener">PubChem</a>` : '';
    const people = isOne && known && (measured || source) ? `Measured by people: ${measured || 'on record'}.${source}` : '';
    const amount = batch * BigInt(first!.each);
    const naming = isOne && molecule.atoms.length > 1 ? `<br>${namedFromText(first!.name, known?.name)}` : '';
    write('name', heading(title, `${isOne ? formulaMarkup(counts) : listProducts(products)}${choices.count > 1 ? `, arrangement ${choices.chosen + 1} of ${choices.count}` : ''}${naming}`));
    writeEach('result', [piece(`${countMarkup(amount)}${notationMarkup(amount)}`, 'made'), piece(listed(facts), 'made'), ...traits, ...[falls, ash, people].map((told) => piece(told, 'made'))]);
    if (!view) write('flat', reading ? drawMolecule(molecule, places, escaped(title)) : '');
  };

  const showStrip = (): void => {
    const owned = ELEMENTS.filter(({ symbol }) => hold.countOf(symbol) > 0n).sort((a, b) => Number(hold.countOf(b.symbol) / 1000n - hold.countOf(a.symbol) / 1000n));
    const made = catalogue.entries().filter(({ identity }) => hold.countOf(identity) > 0n);
    if (!room) return;
    const tile = (kind: string, label: string, paint: string, letters: number): Tile => {
      const units = letters < 5 ? 1 : letters < 11 ? 2 : 3;
      return { units, markup: `<button data-key="tile-${kind}" data-add="${kind}" data-units="${units}" aria-label="Add ${escaped(nameOf(kind))}" style="--units:${units};--fill:${paint};--full:100%"><b>${label}</b><small>${powerMarkup(hold.countOf(kind)).replace(/^[\d.]+ × /, '')}</small><i class="line"></i></button>` };
    };
    const lettersIn = (counts: Counts): number => formulaParts(counts).reduce((sum, [symbol, count]) => sum + symbol.length + (count > 1 ? String(count).length : 0), 0);
    const tiles = [
      ...owned.map(({ symbol }) => tile(symbol, symbol, paintOf(symbol), symbol.length)),
      ...made.map(({ identity, molecule }) => tile(identity, formulaMarkup(countAtoms(molecule.atoms)), INKS.sand, lettersIn(countAtoms(molecule.atoms)))),
    ];
    const shape = pickerShape(room.wide - 2 * room.edge, room.tall);
    const all = pickerSlides(tiles, shape);
    const rowOf = (row: readonly Tile[]): string => `<div class="tiles">${row.map(({ markup }) => markup).join('')}</div>`;
    strip.toggleAttribute('data-stacked', shape.isStacked);
    part('picker-count').hidden = all.length < 2;
    writeEach('picker', all.length ? all.map((rows) => `<div>${rows.map(rowOf).join('')}</div>`) : [`<p>${parts.canMine ? 'The hold is empty. Break an asteroid on the Atoms page.' : 'The hold is empty. Fly up and break asteroids, and their atoms land here. Until then, pick atoms on the Atoms page to see what they would make.'}</p>`]);
    const count = Math.max(1, all.length);
    if (atomSlides === count) return;
    atomSlides = count;
    picker.settle();
  };

  const showTable = (): void => {
    writeEach('table', tableOf((element) => {
      const count = hold.countOf(element.symbol);
      const { power } = scientific(count);
      return cell(element, `data-about="${element.symbol}"`, element.symbol === about, count ? `10<sup>${power}</sup>` : '', count ? Math.max(6, (power / FULLEST_POWER) * 100) : 0);
    }));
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
    writeEach('about', [escaped(notes.get(about) ?? ''), `${countMarkup(count)}${notationMarkup(count)}`, listed(facts), shellRings(element)].map((told) => piece(told)));
  };

  const showStrengths = (): void => {
    const [a, b] = pair;
    writeEach('pairs', tableOf((element) => {
      const strength = meetingOf(a, element.symbol)?.strength;
      return cell(element, `data-with="${element.symbol}"`, element.symbol === b, strength === undefined ? '' : `${Math.round(strength)}`, Math.min(100, ((strength ?? 0) / TIGHTEST) * 100));
    }));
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
    const facts = meeting ? [leanDrawing(first, second, meeting.lean), listed([['One bond holds with', `${Math.round(meeting.strength)} kJ/mol`], ['Bond length', `${Math.round(meeting.length * 100)} pm`]])] : [];
    const made = simplest && counts ? [`<h2>${nameMarkup(titled(known?.name ?? simplest.name.text))}, ${formulaMarkup(counts)}</h2><p>${namedFromText(simplest.name, known?.name)}</p>`, isLump ? 'Two metals rarely stop at one molecule: many of them pack into an alloy.' : 'The smallest molecule in which both use every electron they can share.', drawMolecule(simplest.molecule, simplest.places, escaped(known?.name ?? simplest.name.text))] : [];
    writeEach('pair', [whyText(a, b, meeting), ...facts, ...made].map((told) => piece(told)));
    write('pairs-note', `Every number is one bond with ${first.name.toLowerCase()}, in kJ/mol. Tap an atom to pair it. Tap the paired atom again to follow it instead.`);
  };

  const showShelf = (): void => {
    const made = catalogue.entries().filter(({ identity }) => hold.countOf(identity) > 0n);
    const named = catalogue.entries().filter(({ known }) => known).length;
    write('shelf-title', made.length ? `${made.length} ${made.length === 1 ? 'molecule' : 'molecules'} made` : 'Nothing made yet');
    write('shelf-note', `${named} of ${names.size.toLocaleString('en')} common names on record found so far. Everything else goes by its scientific name. Pour a molecule back to join it with others, or take it apart to get its atoms back.`);
    writeEach('shelved', made.map(({ identity, molecule, places, title, known, name }) => {
      const count = hold.countOf(identity);
      const counts = countAtoms(molecule.atoms);
      return `<article class="piece shelved"><div class="picture">${places ? drawMolecule(molecule, places, escaped(title)) : ''}</div><h2>${nameMarkup(title)}, ${formulaMarkup(counts)}</h2>${name ? `<p>${namedFromText(name, known?.name)}</p>` : ''}<div>${countMarkup(count)}${notationMarkup(count)}</div><p class="weight">${weightText(gramsOf(count, massOf(counts)))}${known?.boils ? `, boils at ${celsiusText(known.boils)}` : ''}</p><div class="choice"><button data-add="${identity}" data-then="molecule">Pour in</button><button data-apart="${identity}">Take apart</button></div></article>`;
    }));
    drawShelf();
  };

  const showMethod = (): void => {
    write('proof', piece(`<h2>Checked against ${proof.molecules.toLocaleString('en')} measured molecules: half are within ${proof.middlePercentOff}%, nine in ten within ${proof.ninetyPercentWithin}%</h2>${proofDrawing(proof)}`, '', 'proof'));
    const right = proof.built.flatMap(([, name]) => (name ? [`<li>${escaped(titled(name))}</li>`] : []));
    const lists = Array.from({ length: Math.ceil(right.length / NAMES_PER_PIECE) }, (_, index) => right.slice(index * NAMES_PER_PIECE, (index + 1) * NAMES_PER_PIECE).join(''));
    writeEach('built', lists.map((names, index) => piece(`${index ? '' : `<h2>${right.length} of ${proof.built.length} well-known molecules rebuilt correctly from loose atoms</h2>`}<ul class="built">${names}</ul>`)));
  };

  const PAGE_DUTIES: Readonly<Record<PageName, readonly (() => void)[]>> = { molecule: [], atoms: [showTable, showAtom], pairs: [showStrengths, showPair], shelf: [showShelf], method: [showMethod] };
  const lengthsNow = (): readonly number[] => PAGES.map((name) => lengths.get(name)!);
  const sheets = new Map(PAGES.map((name) => [name, find(`[data-page="${name}"] .sheet`)]));
  const tabs = [...lab.querySelectorAll<HTMLElement>('[data-go]')];
  const showLeaf = (count: string, progress: string, { within, of }: Leaf): void => {
    write(count, `${within + 1} of ${of}`);
    write(progress, Array.from({ length: of }, (_, index) => `<i${index <= within ? ' data-passed' : ''}></i>`).join(''));
  };
  const strip = part('strip');
  let atomSlides = 1;
  const picker = bindAtomPicker({ strip, track: part('picker'), isCalm, slides: () => atomSlides, turned: (leaf) => showLeaf('picked', 'picker-progress', leaf) }, signal);
  const slides = bindSlides({ track: pages, names: tabs, isShown: () => !isPicking(strip) && !document.activeElement?.matches('input, select'), isCalm, lengths: lengthsNow, turned: (leaf) => showLeaf('count', 'progress', leaf) }, signal);
  const goTo = (name: PageName): void => slides.goTo(PAGES.indexOf(name));

  const measureRoom = (): void => {
    if (signal.aborted) return;
    const sheet = sheets.get(shown)!;
    room = roomFor(pages.clientWidth, sheet.clientHeight, parseFloat(getComputedStyle(sheet).paddingLeft));
    PAGES.forEach((name) => unlaid.add(name));
    slides.settle();
    picker.settle();
    refresh();
  };
  const layOut = (name: PageName): void => {
    if (!room) return;
    unlaid.delete(name);
    const count = layPage(name, sheets.get(name)!, room);
    if (count === lengths.get(name)) return;
    lengths.set(name, count);
    const page = find(`[data-page="${name}"]`);
    page.style.flexBasis = `${100 * count}%`;
    page.dataset.slides = String(count);
    part(`stops-${name}`).innerHTML = Array.from({ length: count }, (_, index) => `<i class="stop" style="left:${(100 * index) / count}%"></i>`).join('');
    slides.settle();
  };
  const duties: (() => void)[] = PAGES.flatMap((name) => PAGE_DUTIES[name]);
  const show = (): void => {
    if (isStale) duties.unshift(...PAGE_DUTIES[shown], showResult, showPortions, showStrip);
    isStale = false;
    const next = duties.shift();
    next?.();
    for (let index = duties.indexOf(next!); index >= 0; index = duties.indexOf(next!)) duties.splice(index, 1);
    const waiting = unlaid.has(shown) ? shown : PAGES.find((name) => unlaid.has(name));
    if (waiting) layOut(waiting);
  };
  const refresh = (): void => {
    isStale = true;
  };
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
      const { act, kind, step, add: added, then, join, about: chosen, meet, with: partner, recipe, apart, turn, pick } = button.dataset;
      if (turn) return slides.turn(Number(turn));
      if (pick) return picker.turn(Number(pick));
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
      const name = PAGES[leafAt(slideAt(pages.scrollLeft, pages.clientWidth, slidesIn(lengthsNow())), lengthsNow()).name];
      if (!name || name === shown) return;
      shown = name;
      refresh();
    },
    { signal, passive: true },
  );
  pages.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Element && event.target.closest('canvas, input, select')) event.stopImmediatePropagation();
  }, { signal, capture: true });

  find('[data-act="close"]').hidden = !parts.onClose;
  part('mine').hidden = !parts.canMine;
  const watching = new ResizeObserver(measureRoom);
  watching.observe(pages);
  signal.addEventListener('abort', () => watching.disconnect(), { once: true, signal: new AbortController().signal });
  void document.fonts.ready.then(measureRoom);
  bench.watch(refresh);
  const unwatch = hold.watch(refresh);
  signal.addEventListener('abort', unwatch, { once: true, signal: new AbortController().signal });
  bench.fill(FIRST_RECIPE);
  pages.focus({ preventScroll: true });
  const isReady = createMoleculeView(canvas, parts.world, bench, isCalm, signal).then(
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
      stopped: (error) => {
        part('says').textContent = 'The laboratory stopped on an error. Close it and open it again to go on.';
        reportError(error);
      },
    },
    signal,
  );
  return { bench, goTo, isReady, mirror: (world) => view?.mirror(world), draw: () => view?.draw(1) };
}

