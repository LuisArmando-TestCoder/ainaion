/** @central The laboratory. `openLaboratory` lays it over any page, reads and writes one hold, and closes cleanly through its signal. The ship opens it from its menu and gives it atoms with `hold.take`. */
import { startFixedStepLoop } from '../../engine/clock/index.ts';
import {
  atomsIn,
  ROCKS,
  type RockKind,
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
import { BENCH, type Bench, createBench } from './bench.ts';
import { type Catalogue, titled } from './catalogue.ts';
import type { Product, Study } from './chemist.ts';
import { type Chemistry } from './chemistry.ts';
import { drawMolecule } from './drawing.ts';
import { createMoleculeView, type MoleculeView } from './molecule-view.ts';
import { layPage, type PageRoom, roomFor } from './leaves.ts';
import { LOOK } from './look.ts';
import { bindGlass, type GlassPanels } from '../pictures/glass-panels.ts';
import { bindPictures } from '../pictures/live-pictures.ts';
import { LABORATORY, PAGES, type PageName } from './page.ts';
import { createWireShelf, wireAtom, wireMolecule, wirePair } from './wire-forms.ts';
import { atomBall, atomPaint, sign, type Sign, type SignModels, signs } from './sign.ts';
import type { SignName } from './signs.ts';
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
  readonly pictures: SignModels;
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
  readonly glass: GlassPanels['shown'];
  readonly isReady: Promise<void>;
}

const NOON = 12;
const FIRST_ROCK = { kind: 'stone', across: 10 } as const satisfies { kind: RockKind; across: number };
const FULLEST_POWER = 34;
const SIGNS_IN_A_ROW = 3;
const DOT = 3.4;
const CENTRED_LEAN = 0.04;
const FIRST_RECIPE = { H: 2, O: 1 } as const;
const TIGHTEST = 620;
const CLEAR_FALL = 100;
const FULL = `Illo es plen. Un molecula pote haber hic al maximo ${BENCH.mostAtoms} atomos.`;
const WRITTEN_DOWN = '<p>Iste molecula esseva scribite in avantia. Le atomos libere non lo ha trovate per se mesme.</p>';
const NAME_LENGTHS = { short: 14, long: 30, longest: 60 } as const;

const NAMES_PER_PIECE = 10;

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
  `<button data-key="${element.symbol}" ${data}${amount ? '' : ' data-none'} aria-pressed="${isChosen}" aria-label="${element.name}" style="${placeInTable(element)};--full:${full.toFixed(1)}%;${atomPaint(element.symbol)}">${atomBall(element.symbol)}<small>${amount}</small><i class="line"></i></button>`;
const tableOf = (cellOf: (element: Element) => string): readonly string[] => BLOCKS.map(([block, across]) => `<div data-glass="card" class="piece block" style="--across:${across}">${ELEMENTS.filter((element) => blockOf(element) === block).map(cellOf).join('')}</div>`);

const piece = (markup: string, lane = '', kind = ''): string => (markup ? `<div data-glass="card" class="piece ${kind}"${lane && ` data-lane="${lane}"`}>${markup}</div>` : '');

const lengthOf = (name: string): string => Object.entries(NAME_LENGTHS).find(([, most]) => name.length <= most)?.[0] ?? 'endless';
const heading = (name: string, under = ''): string => `<h1 data-length="${lengthOf(name)}">${nameMarkup(name)}</h1>${under ? `<small>${under}</small>` : ''}`;
const signsOf = (all: readonly (Sign | false | undefined | 0)[]): string => signs(all.filter((each): each is Sign => Boolean(each)));
const wire = (name: string, label: string): string => `<div class="wire" data-wire="${name}" role="img" aria-label="${label}"></div>`;
const atomBallOf = ({ symbol }: Element): string => `<span style="${atomPaint(symbol)}">${atomBall(symbol)}</span>`;
const pictured = (picture: SignName, words: string): string => `<div class="told">${sign({ picture, name: '' })}<p>${words}</p></div>`;

function proofDrawing({ points }: Proof): string {
  const most = 14000;
  const [wide, tall, left, low] = [390, 330, 68, 288];
  const x = (value: number): number => left + (value / most) * (wide - left - 12);
  const y = (value: number): number => low - (value / most) * (low - 14);
  const dots = points.filter(([real]) => real! < most).map(([real, found]) => `M${(x(real!) - DOT).toFixed(1)} ${y(found!).toFixed(1)}a${DOT} ${DOT} 0 1 0 ${2 * DOT} 0a${DOT} ${DOT} 0 1 0 ${-2 * DOT} 0`);
  const marks = [0, 4000, 8000, 12000].map((value) => `<text x="${x(value)}" y="${low + 18}" text-anchor="middle">${value.toLocaleString('en')}</text><text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${value ? value.toLocaleString('en') : ''}</text>`);
  return `<svg viewBox="0 0 ${wide} ${tall}" role="img" aria-label="Energia calculate hic contra energia mesurate in laboratorios. Le punctos seque le diagonal."><line x1="${x(0)}" y1="${y(0)}" x2="${x(most)}" y2="${y(most)}" stroke="currentColor"/><path d="${dots.join('')}" fill="none" stroke="currentColor" stroke-opacity=".7"/>${marks.join('')}<text x="${wide - 12}" y="${tall - 4}" text-anchor="end">mesurate, kJ/mol</text><text x="${left + 6}" y="16">calculate hic, kJ/mol</text></svg>`;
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
  lab.setAttribute('aria-label', 'Laboratorio de atomos');
  lab.toggleAttribute('data-plain', !parts.world);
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
  let isRewritten = false;
  const keepingFocus = (place: HTMLElement, change: () => void): void => {
    const focused = document.activeElement instanceof HTMLElement && place.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
    change();
    isRewritten = true;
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
  const wires = createWireShelf();
  const pictures = bindPictures(lab, { picture: parts.pictures, wire: wires.models }, isCalm, signal, true);
  const glass = bindGlass(lab);
  let rock: { readonly kind: RockKind; readonly across: number } = FIRST_ROCK;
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
  const ballOf = (kind: string): string => (isElement(kind) ? atomBall(kind) : `<b class="ball made">${formulaMarkup(countAtoms(catalogue.entryOf(kind)?.molecule.atoms ?? []))}</b>`);
  const paintsOf = (kind: string): string => (isElement(kind) ? atomPaint(kind) : '');
  const nameOfProduct = ({ identity, molecule, name }: Product): string => {
    if (molecule.atoms.length === 1) return `${elementOf(molecule.atoms[0]!).name.toLowerCase()} libere`;
    const known = names.find(identity);
    if (known) return escaped(known.name);
    return name.from === 'structure' ? nameMarkup(name.text) : formulaMarkup(countAtoms(molecule.atoms));
  };
  const wireOf = (identity: string, molecule: Molecule, places: readonly Place[], name: string): string => wire(wires.keep(`molecule ${escaped(identity)}`, () => wireMolecule(molecule, places)), escaped(name));
  const leanOf = (one: Element, other: Element, lean: number): string => `${wire(wires.keep(`pair ${one.symbol} ${other.symbol}`, () => wirePair(one, other, lean), { sways: true }), `Le par compartite es ${Math.abs(lean) < CENTRED_LEAN ? 'in le medio' : `verso ${lean > 0 ? other.name : one.name}`}`)}<div class="ends">${atomBallOf(one)}${atomBallOf(other)}</div>`;
  const listProducts = (products: readonly Product[]): string => products.map((product) => `${product.each > 1 ? `${product.each} ` : ''}${nameOfProduct(product)}`).join(' + ');

  const showPortions = (): void => {
    write('says', says);
    const spending = bench.spending();
    const rows = bench.ingredients().map(({ kind, portions }) => {
      const wanted = spending[kind]!;
      const have = hold.countOf(kind);
      const name = escaped(nameOf(kind));
      const steps = `<span class="steps"><button data-key="less-${kind}" data-step="-1" data-kind="${kind}" aria-label="Minus ${name}">−</button><output>${portions}</output><button data-key="more-${kind}" data-step="1" data-kind="${kind}" aria-label="Plus ${name}">+</button></span>`;
      const short = have < wanted ? `<span class="short">Le deposito ha ${have ? spokenMarkup(have) : 'nihil'}</span>` : '';
      return `<div data-glass="card" class="piece portion" data-lane="recipe" style="${paintsOf(kind)}"><div class="sign">${ballOf(kind)}<small>${name}</small></div>${steps}<div>${countMarkup(wanted)}${notationMarkup(wanted)}${short}</div></div>`;
    });
    writeEach('portions', rows.length ? rows : [piece('Tocca un atomo in basso pro adder lo.', 'recipe')]);
    write('step', spokenMarkup(10n ** BigInt(bench.power())));
    find<HTMLInputElement>('#lab-power').value = String(bench.power());
    lab.querySelectorAll<HTMLElement>('[data-join]').forEach((button) => button.setAttribute('aria-pressed', String((button.dataset.join === 'whole') === bench.staysWhole())));
    if (part('heat').hidden !== bench.staysWhole()) unlaid.add('molecule');
    part('heat').hidden = bench.staysWhole();
    write('degrees', `${bench.celsius().toLocaleString('en')} °C`);
    find<HTMLInputElement>('#lab-heat').value = String(bench.celsius());
  };

  const showResult = (): void => {
    const { products, molecule, places, reading, choices, isWrittenDown } = bench.picture();
    find<HTMLButtonElement>('[data-act="make"]').disabled = !bench.canMake();
    find<HTMLButtonElement>('[data-act="rearrange"]').disabled = choices.count < 2;
    find<HTMLButtonElement>('[data-act="empty"]').disabled = !bench.atoms().length;
    if (!products.length) {
      write('name', bench.atoms().length ? heading('Le atomos se uni', formulaMarkup(countAtoms(bench.atoms()))) : heading('Ancora nihil unite'));
      return writeEach('result', []);
    }
    const [first] = products;
    const isOne = products.length === 1 && first!.each === 1;
    const known = names.find(first!.identity);
    const counts = countAtoms(molecule.atoms);
    const batch = 10n ** BigInt(bench.power());
    const title = isOne ? (molecule.atoms.length === 1 ? 'Un atomo sol' : titled(known?.name ?? first!.name.text)) : 'Un mixtura';
    const bend = isOne ? widestBend(molecule, places) : undefined;
    const traits = reading?.traits ?? [];
    const found: readonly (Sign | false | undefined)[] = reading
      ? [
          { picture: 'holds', name: 'Se tene con', value: `${Math.round(reading.holds).toLocaleString('en')} kJ/mol` },
          bend && { picture: 'bend', name: `Angulo ${bend.atoms}`, value: `${Math.round(bend.degrees)}°` },
          isOne && { picture: 'lean', name: 'Carga inclinate', value: `${reading.dipole.toFixed(2)} D` },
          { picture: 'weighs', name: 'Pesa', value: weightText(gramsOf(batch, massOf(counts))) },
          traits.includes('fuel') && { picture: 'burning', name: 'Combustion da', value: `${perKilogram(reading.heats.burning ?? 0, counts).toFixed(1)} MJ/kg` },
          ...(isOne ? traits.map((trait): Sign => ({ picture: trait, name: TRAIT_WORDS[trait][0], tells: TRAIT_WORDS[trait][1] })) : []),
        ]
      : [];
    const falls = reading?.settled.length && (reading.heats.settling ?? 0) > CLEAR_FALL ? pictured('falls', `Illo prefere esser ${listProducts(reading.settled)}`) : '';
    const ash = reading?.burnt.length && traits.includes('fuel') ? pictured('ash', `Illo arde a ${listProducts(reading.burnt)}`) : '';
    const measured: readonly (Sign | false | undefined | 0)[] = isOne && known
      ? [
          known.melts && { picture: 'melts', name: 'Funde a', value: celsiusText(known.melts) },
          known.boils && { picture: 'boils', name: 'Bulli a', value: celsiusText(known.boils) },
          known.ignites && { picture: 'ignites', name: 'Prende foco a', value: celsiusText(known.ignites) },
          known.warming && known.warming > 1 && { picture: 'warming', name: 'Caleface le aere', value: `${known.warming.toLocaleString('en')} × CO<sub>2</sub>` },
        ]
      : [];
    const source = known?.compound ? `, <a href="https://pubchem.ncbi.nlm.nih.gov/compound/${known.compound}" target="_blank" rel="noopener">PubChem</a>` : '';
    const people = measured.some(Boolean) ? `<p>Mesurate per humanos${source}</p>${signsOf(measured)}` : '';
    const amount = batch * BigInt(first!.each);
    const naming = isOne && molecule.atoms.length > 1 ? `<br>${namedFromText(first!.name, known?.name)}` : '';
    write('name', heading(title, `${isOne ? formulaMarkup(counts) : listProducts(products)}${choices.count > 1 ? `, arrangiamento ${choices.chosen + 1} de ${choices.count}` : ''}${naming}`));
    writeEach('result', [piece(`${countMarkup(amount)}${notationMarkup(amount)}`, 'made'), piece(signsOf(found), 'made'), ...[isWrittenDown ? WRITTEN_DOWN : '', falls, ash, people].map((told) => piece(told, 'made'))]);
    if (!view) write('flat', reading ? drawMolecule(molecule, places, escaped(title)) : '');
  };

  const showStrip = (): void => {
    const owned = ELEMENTS.filter(({ symbol }) => hold.countOf(symbol) > 0n).sort((a, b) => Number(hold.countOf(b.symbol) / 1000n - hold.countOf(a.symbol) / 1000n));
    const made = catalogue.entries().filter(({ identity }) => hold.countOf(identity) > 0n);
    if (!room) return;
    const tile = (kind: string, letters: number): Tile => {
      const units = letters < 5 ? 1 : letters < 11 ? 2 : 3;
      return { units, markup: `<button data-key="tile-${kind}" data-add="${kind}" data-units="${units}" aria-label="Adder ${escaped(nameOf(kind))}" style="--units:${units};${paintsOf(kind)}">${ballOf(kind)}<small>${powerMarkup(hold.countOf(kind)).replace(/^[\d.]+ × /, '')}</small></button>` };
    };
    const lettersIn = (counts: Counts): number => formulaParts(counts).reduce((sum, [symbol, count]) => sum + symbol.length + (count > 1 ? String(count).length : 0), 0);
    const tiles = [
      ...owned.map(({ symbol }) => tile(symbol, symbol.length)),
      ...made.map(({ identity, molecule }) => tile(identity, lettersIn(countAtoms(molecule.atoms)))),
    ];
    const shape = pickerShape(room.wide - 2 * room.edge, room.tall);
    const all = pickerSlides(tiles, shape);
    const rowOf = (row: readonly Tile[]): string => `<div class="tiles">${row.map(({ markup }) => markup).join('')}</div>`;
    strip.toggleAttribute('data-stacked', shape.isStacked);
    part('picker-count').hidden = all.length < 2;
    writeEach('picker', all.length ? all.map((rows) => `<div>${rows.map(rowOf).join('')}</div>`) : [`<p>${parts.canMine ? 'Le deposito es vacue. Rumpe un asteroide in le pagina Atomos.' : 'Le deposito es vacue. Vola in alto e rumpe asteroides, e lor atomos arriva hic. Usque alora, elige atomos in le pagina Atomos pro vider lo que illos facerea.'}</p>`]);
    const count = Math.max(1, all.length);
    if (atomSlides === count) return;
    atomSlides = count;
    picker.settle();
  };

  const writeTable = (name: string, blocks: readonly string[], again: () => void): void => {
    const next = (written.get(name)?.length ?? 0) + 1;
    writeEach(name, blocks.slice(0, next));
    if (next < blocks.length) duties.push(again);
  };
  const showTable = (): void => {
    writeTable('table', tableOf((element) => {
      const count = hold.countOf(element.symbol);
      const { power } = scientific(count);
      return cell(element, `data-about="${element.symbol}"`, element.symbol === about, count ? `10<sup>${power}</sup>` : '', count ? Math.max(6, (power / FULLEST_POWER) * 100) : 0);
    }), showTable);
  };
  const showAtom = (): void => {
    const element = elementOf(about);
    const count = hold.countOf(about);
    const outer = element.shells[element.shells.length - 1]!;
    const most = mostPairs(element);
    write('atom', heading(element.name));
    const doors: readonly Sign[] = [
      { picture: 'add', name: 'Adder lo', does: `data-key="add" data-add="${about}" data-then="molecule"` },
      { picture: 'pairs', name: 'Su pares', does: `data-key="meet" data-meet="${about}"` },
    ];
    const facts: readonly Sign[] = [
      { picture: 'outer', name: 'Electrones exterior', value: `${outer}` },
      { picture: 'share', name: most === 1 ? 'Par a compartir' : 'Pares a compartir', value: `${most}` },
      { picture: 'pull', name: 'Attraction', value: `${element.guessed.includes('pull') ? '≈ ' : ''}${element.pull.toFixed(2)}` },
      { picture: 'radius', name: 'Radio', value: `${Math.round(element.radii[0]! * 100)} pm` },
      { picture: 'oneWeighs', name: 'Un pesa', value: `${element.mass} u` },
      { picture: 'hold', name: 'In le deposito', value: weightText(gramsOf(count, element.mass)) },
    ];
    writeEach('about', [wire(wires.keep(`atom ${about}`, () => wireAtom(element), { sways: true, pitch: 0.35 }), `${element.shells.length} stratos con ${element.shells.join(', ')} electrones`), signs(doors), signs(facts.slice(0, SIGNS_IN_A_ROW)), signs(facts.slice(SIGNS_IN_A_ROW)), `${countMarkup(count)}${notationMarkup(count)}`, escaped(notes.get(about) ?? '')].map((told) => piece(told)));
    lab.querySelectorAll<HTMLElement>('[data-rock]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.rock === rock.kind)));
    lab.querySelectorAll<HTMLElement>('[data-across]').forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.across) === rock.across)));
  };

  const showStrengths = (): void => {
    const [a, b] = pair;
    writeTable('pairs', tableOf((element) => {
      const strength = meetingOf(a, element.symbol)?.strength;
      return cell(element, `data-with="${element.symbol}"`, element.symbol === b, strength === undefined ? '' : `${Math.round(strength)}`, Math.min(100, ((strength ?? 0) / TIGHTEST) * 100));
    }), showStrengths);
  };
  const showPair = (): void => {
    const [a, b] = pair;
    const [first, second] = [elementOf(a), elementOf(b)];
    const meeting = meetingOf(a, b);
    const simplest = meeting && simplestOf(`${a}-${b}`, meeting.atoms);
    const counts = meeting && countAtoms(meeting.atoms);
    const known = simplest && names.find(simplest.identity);
    const isLump = isMetal(first) && isMetal(second);
    write('meeting', heading(a === b ? `${first.name} con se mesme` : `${first.name} con ${second.name.toLowerCase()}`));
    const recipe = counts && formulaParts(counts).map(([symbol, count]) => `${symbol}:${count}`).join(',');
    const facts = signsOf([
      recipe !== undefined && { picture: 'make', name: 'Unir los', does: `data-key="join" data-recipe="${recipe}"` },
      meeting && { picture: 'holds', name: 'Un ligamine', value: `${Math.round(meeting.strength)} kJ/mol` },
      meeting && { picture: 'length', name: 'Longitude', value: `${Math.round(meeting.length * 100)} pm` },
    ]);
    const made = simplest && counts ? `${wireOf(simplest.identity, simplest.molecule, simplest.places, known?.name ?? simplest.name.text)}<h2>${nameMarkup(titled(known?.name ?? simplest.name.text))}, ${formulaMarkup(counts)}</h2><p>${isLump ? 'Duo metallos rarmente se arresta a un molecula. Multes forma un alligato.' : namedFromText(simplest.name, known?.name)}</p>` : '';
    writeEach('pair', [meeting ? leanOf(first, second, meeting.lean) : '', whyText(a, b, meeting), facts, made].map((told) => piece(told)));
    write('pairs-note', `Le numeros es un ligamine con ${first.name.toLowerCase()}, in kJ/mol. Tocca de novo le atomo del par pro sequer lo.`);
  };

  const showShelf = (): void => {
    const made = catalogue.entries().filter(({ identity }) => hold.countOf(identity) > 0n);
    const named = catalogue.entries().filter(({ known }) => known).length;
    write('shelf-title', made.length ? `${made.length} ${made.length === 1 ? 'molecula' : 'moleculas'} facite` : 'Ancora nihil facite');
    write('shelf-note', `${named} de ${names.size.toLocaleString('en')} nomines commun registrate trovate usque ora.`);
    writeEach('shelved', made.map(({ identity, molecule, places, title, known, name }) => {
      const count = hold.countOf(identity);
      const counts = countAtoms(molecule.atoms);
      return `<article data-glass="card" class="piece shelved">${places ? wireOf(identity, molecule, places, title) : '<div class="wire"></div>'}<h2>${nameMarkup(title)}, ${formulaMarkup(counts)}</h2>${name ? `<p>${namedFromText(name, known?.name)}</p>` : ''}<div>${countMarkup(count)}${notationMarkup(count)}</div><p class="weight">${weightText(gramsOf(count, massOf(counts)))}${known?.boils ? `, bulli a ${celsiusText(known.boils)}` : ''}</p>${signs([{ picture: 'pour', name: 'Versar', does: `data-key="pour-${identity}" data-add="${identity}" data-then="molecule"` }, { picture: 'apart', name: 'Disfacer', does: `data-key="apart-${identity}" data-apart="${identity}"` }])}</article>`;
    }));
    drawShelf();
  };

  const showMethod = (): void => {
    write('proof', piece(`<h2>Verificate contra ${proof.molecules.toLocaleString('en')} moleculas mesurate: le medietate es intra ${proof.middlePercentOff}%, nove de dece intra ${proof.ninetyPercentWithin}%</h2>${proofDrawing(proof)}`, '', 'proof'));
    const right = proof.built.flatMap(([, name]) => (name ? [`<li>${escaped(titled(name))}</li>`] : []));
    const lists = Array.from({ length: Math.ceil(right.length / NAMES_PER_PIECE) }, (_, index) => right.slice(index * NAMES_PER_PIECE, (index + 1) * NAMES_PER_PIECE).join(''));
    writeEach('built', lists.map((names, index) => piece(`${index ? '' : `<h2>${right.length} de ${proof.built.length} moleculas ben cognoscite reconstruite correctemente ab atomos libere</h2>`}<ul class="built">${names}</ul>`)));
  };

  const PAGE_DUTIES: Readonly<Record<PageName, readonly (() => void)[]>> = { molecule: [], atoms: [showTable, showAtom], pairs: [showStrengths, showPair], shelf: [showShelf], method: [showMethod] };
  const lengthsNow = (): readonly number[] => PAGES.map((name) => lengths.get(name)!);
  const sheets = new Map(PAGES.map((name) => [name, find(`[data-page="${name}"] .sheet`)]));
  const tabs = [...lab.querySelectorAll<HTMLElement>('[data-go]')];
  const showLeaf = (count: string, progress: string, { within, of }: Leaf): void => {
    write(count, `${within + 1} de ${of}`);
    write(progress, Array.from({ length: of }, (_, index) => `<i${index <= within ? ' data-passed' : ''}></i>`).join(''));
  };
  const strip = part('strip');
  let atomSlides = 1;
  const picker = bindAtomPicker({ strip, track: part('picker'), isCalm, slides: () => atomSlides, turned: (leaf) => showLeaf('picked', 'picker-progress', leaf) }, signal);
  const slides = bindSlides({ track: pages, names: tabs, isShown: () => !isPicking(strip) && !document.activeElement?.matches('input'), isCalm, lengths: lengthsNow, turned: (leaf) => showLeaf('count', 'progress', leaf) }, signal);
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
  const show = (): boolean => {
    if (isStale) duties.unshift(...PAGE_DUTIES[shown], showResult, showPortions, showStrip);
    isStale = false;
    const next = duties.shift();
    for (let index = duties.indexOf(next!); index >= 0; index = duties.indexOf(next!)) duties.splice(index, 1);
    next?.();
    if (isRewritten) {
      pictures.renew();
      glass.renew();
    }
    isRewritten = false;
    const waiting = unlaid.has(shown) ? shown : PAGES.find((name) => unlaid.has(name));
    if (waiting) layOut(waiting);
    return waiting !== undefined;
  };
  const refresh = (): void => {
    isStale = true;
  };
  const add = (kind: string): void => {
    says = bench.change(kind, 1) ? '' : FULL;
    refresh();
  };
  const make = (): void => {
    const products = bench.make();
    says = products.length ? `Facite: ${listProducts(products)}, ${spokenMarkup(10n ** BigInt(bench.power()))} de cata gruppo. Illo es in le collection.` : '';
    refresh();
  };
  const mine = (): void => hold.take(atomsIn(rock.kind, rock.across / 2));

  const acts: Readonly<Record<string, () => void>> = { make, mine, rearrange: bench.rearrange, empty: bench.empty, close: () => parts.onClose?.() };
  lab.addEventListener(
    'click',
    (event) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>('button') : null;
      if (!button) return;
      const { act, kind, step, add: added, then, join, about: chosen, meet, with: partner, recipe, apart, turn, pick, rock: kindOfRock, across } = button.dataset;
      if (turn) return slides.turn(Number(turn));
      if (pick) return picker.turn(Number(pick));
      if (act) acts[act]?.();
      if (kind && step) says = bench.change(kind, Number(step)) ? '' : FULL;
      if (added) add(added);
      if (then) goTo('molecule');
      if (join) bench.setRules(join === 'whole', bench.celsius());
      if (chosen) about = chosen;
      if (across) rock = { ...rock, across: Number(across) };
      if (kindOfRock) rock = { ...rock, kind: ROCKS.find((each) => each === kindOfRock) ?? rock.kind };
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
    if (event.target instanceof Element && event.target.closest('#molecule-view, input')) event.stopImmediatePropagation();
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
        const isBusy = show();
        if (!isBusy) pictures.paint(frameSeconds, NOON);
        if (pages.scrollLeft < pages.clientWidth) view?.draw(frameSeconds);
      },
      stopped: (error) => {
        part('says').textContent = 'Le laboratorio se ha arrestate con un error. Claude lo e aperi lo de novo pro continuar.';
        reportError(error);
      },
    },
    signal,
  );
  return { bench, goTo, isReady, mirror: (world) => view?.mirror(world), draw: () => view?.draw(1), glass: glass.shown };
}

