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
  assemble,
  settledShape,
  angleBetween,
  neighboursOf,
  type Molecule,
  type Place,
} from '../../engine/matter/index.ts';
import { type Bench, createBench, type Product } from './bench.ts';
import { type Catalogue, titled } from './catalogue.ts';
import { drawMolecule } from './drawing.ts';
import { createJarView, type JarView } from './jar-view.ts';
import { LOOK } from './look.ts';
import { LABORATORY, PAGES, type PageName } from './page.ts';
import { INKS, isDark, paintOf } from './paint.ts';
import { celsiusText, countMarkup, escaped, formulaMarkup, notationMarkup, powerMarkup, spokenMarkup, TRAIT_WORDS, weightText, whyText } from './wording.ts';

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
  readonly names: Names;
  readonly notes: ReadonlyMap<string, string>;
  readonly proof: Proof;
  readonly canMine: boolean;
  readonly onClose: (() => void) | undefined;
}

export interface Laboratory {
  readonly bench: Bench;
  readonly goTo: (page: PageName) => void;
  readonly draw: () => void;
}

const FULLEST_POWER = 34;
const FIRST_RECIPE = { H: 2, O: 1 } as const;
const TIGHTEST = 620;
const CLEAR_FALL = 100;
const MOSTLY_FULL = 75;
const INK_ON: Readonly<Record<PageName, string>> = { jar: INKS.pale, atoms: INKS.deep, pairs: INKS.deep, shelf: INKS.pale, method: INKS.deep };

const placeInTable = ({ group, period, block, number }: Element): string => {
  if (block !== 'f' && group) return `grid-column:${group};grid-row:${period}`;
  const first = period === 6 ? 57 : 89;
  return `grid-column:${number - first + 3};grid-row:${period + 3}`;
};

function strengthPaint(strength: number): string {
  const share = Math.max(0, Math.min(1, strength / TIGHTEST));
  const stops = ['#ffd9c2', '#ff9a6c', '#8c2f4b', '#1b1e3c'].map((hex) => [1, 3, 5].map((from) => parseInt(hex.slice(from, from + 2), 16)));
  const at = share * (stops.length - 1);
  const low = Math.min(stops.length - 2, Math.floor(at));
  return `#${stops[low]!.map((value, index) => Math.round(value + (stops[low + 1]![index]! - value) * (at - low)).toString(16).padStart(2, '0')).join('')}`;
}

function shellRings({ shells, symbol }: Element): string {
  const reach = 22 + shells.length * 11;
  const rings = shells.map((count, shell) => {
    const radius = 26 + shell * 11;
    const isOuter = shell === shells.length - 1;
    const dots = Array.from({ length: count }, (_, index) => {
      const turn = (index / count) * Math.PI * 2 - Math.PI / 2;
      return `<circle cx="${(Math.cos(turn) * radius).toFixed(1)}" cy="${(Math.sin(turn) * radius).toFixed(1)}" r="${isOuter ? 3.4 : 1.7}" fill="${isOuter ? INKS.ember : 'currentColor'}"/>`;
    });
    return `<circle r="${radius}" fill="none" stroke="currentColor" stroke-opacity=".35"/>${dots.join('')}`;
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
  return `<svg viewBox="0 0 300 92" role="img" aria-label="The shared pair sits ${Math.abs(lean) < 0.04 ? 'in the middle' : `toward ${lean > 0 ? b.name : a.name}`}"><line x1="60" y1="46" x2="240" y2="46" stroke="currentColor" stroke-width="3"/>${ball(a, 60, -lean)}${ball(b, 240, lean)}<circle cx="${150 + shift - 6}" cy="46" r="6" fill="${INKS.deep}"/><circle cx="${150 + shift + 8}" cy="46" r="6" fill="${INKS.deep}"/></svg>`;
}

function proofDrawing({ points }: Proof): string {
  const most = 14000;
  const [wide, tall, left, low] = [520, 330, 52, 292];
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
  const write = (name: string, markup: string): void => {
    const place = part(name);
    if (place.dataset.written === markup) return;
    const focused = document.activeElement instanceof HTMLElement && place.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
    place.innerHTML = markup;
    place.dataset.written = markup;
    if (focused) place.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus();
  };
  const bench = createBench(hold, catalogue);
  const pages = part('pages');
  const canvas = find<HTMLCanvasElement>('#jar-view');
  const isCalm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shown: PageName = 'jar';
  let about = 'O';
  let pair: readonly [string, string] = ['H', 'O'];
  let says = '';
  let view: JarView | undefined;
  let isStale = true;

  const nameOf = (kind: string): string => (isElement(kind) ? elementOf(kind).name : (catalogue.entryOf(kind)?.title ?? kind));
  const nameOfProduct = ({ identity, molecule }: Product): string => {
    if (molecule.atoms.length === 1) return `loose ${elementOf(molecule.atoms[0]!).name.toLowerCase()}`;
    const known = names.find(identity);
    return known ? escaped(known.name) : formulaMarkup(countAtoms(molecule.atoms));
  };
  const listProducts = (products: readonly Product[]): string => products.map((product) => `${product.each > 1 ? `${product.each} ` : ''}${nameOfProduct(product)}`).join(' + ');

  const showPortions = (): void => {
    const spending = bench.spending();
    const rows = bench.ingredients().map(({ kind, portions }) => {
      const wanted = spending[kind]!;
      const entry = catalogue.entryOf(kind);
      const paint = isElement(kind) ? paintOf(kind) : INKS.sand;
      const ball = entry ? drawMolecule(entry.molecule, entry.places, '') : kind;
      const have = hold.countOf(kind);
      return `<div class="portion"><span class="ball" style="${entry ? '' : `background:${paint};`}color:${entry || !isDark(paint) ? (entry ? INKS.pale : INKS.deep) : INKS.pale}">${ball}</span><b>${escaped(nameOf(kind))}</b><span class="steps"><button data-key="less-${kind}" data-step="-1" data-kind="${kind}" aria-label="Less ${escaped(nameOf(kind))}">−</button><output>${portions}</output><button data-key="more-${kind}" data-step="1" data-kind="${kind}" aria-label="More ${escaped(nameOf(kind))}">+</button></span><span style="grid-column:1/-1">${countMarkup(wanted)}${notationMarkup(wanted)}${have < wanted ? `<span class="short">The hold has ${have ? spokenMarkup(have) : 'none'}</span>` : ''}</span></div>`;
    });
    write('portions', rows.join('') || '<h2>Empty jar</h2><p>Pick atoms from the row below. Each tap drops in one step.</p>');
    write('step', spokenMarkup(10n ** BigInt(bench.power())));
    find<HTMLInputElement>('#lab-power').value = String(bench.power());
    lab.querySelectorAll<HTMLElement>('[data-join]').forEach((button) => button.setAttribute('aria-pressed', String((button.dataset.join === 'whole') === bench.staysWhole())));
    write('join', bench.staysWhole() ? 'Every atom stays in one molecule, if it can.' : 'Atoms settle however they like. Heat pulls them apart.');
    part('heat').hidden = bench.staysWhole();
    write('degrees', `${bench.celsius().toLocaleString('en')} °C`);
    find<HTMLInputElement>('#lab-heat').value = String(bench.celsius());
  };

  const showResult = (): void => {
    const products = bench.products();
    const molecule = bench.molecule();
    const reading = bench.reading();
    const choices = bench.choices();
    find<HTMLButtonElement>('[data-act="make"]').disabled = !bench.canMake();
    find<HTMLButtonElement>('[data-act="rearrange"]').hidden = choices.count < 2;
    find<HTMLButtonElement>('[data-act="empty"]').disabled = !bench.atoms().length;
    if (!bench.atoms().length) return write('result', '');
    if (!products.length) return write('result', `<div class="result-name"><h2>Joining</h2><p class="formula">${formulaMarkup(countAtoms(bench.atoms()))}</p></div>`);
    const [first] = products;
    const isOne = products.length === 1 && first!.each === 1;
    const known = names.find(first!.identity);
    const counts = countAtoms(molecule.atoms);
    const batch = 10n ** BigInt(bench.power());
    const title = isOne ? (molecule.atoms.length === 1 ? 'A lone atom' : known ? escaped(titled(known.name)) : 'No name yet') : 'A mixture';
    const facts: (readonly [string, string])[] = [];
    if (reading) {
      facts.push(['Holds with', `${Math.round(reading.holds).toLocaleString('en')} kJ/mol`]);
      const bend = isOne ? widestBend(molecule, bench.places()) : undefined;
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
    const people = isOne && known && (measured || source) ? `<p class="known">Measured by people: ${measured || 'on record'}.${source}</p>` : '';
    write(
      'result',
      `<div class="result-name"><h2>${title}</h2><p class="formula">${isOne ? formulaMarkup(counts) : listProducts(products)}${choices.count > 1 ? ` · arrangement ${choices.chosen + 1} of ${choices.count}` : ''}</p></div><div>${countMarkup(batch * BigInt(first!.each))}${notationMarkup(batch * BigInt(first!.each))}</div><dl class="facts">${facts.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('')}</dl><ul class="traits">${traits}</ul>${falls}${ash}${people}`,
    );
    if (!view) write('flat', bench.reading() ? drawMolecule(molecule, bench.places(), title) : '');
  };

  const showStrip = (): void => {
    const owned = ELEMENTS.filter(({ symbol }) => hold.countOf(symbol) > 0n).sort((a, b) => Number(hold.countOf(b.symbol) / 1000n - hold.countOf(a.symbol) / 1000n));
    const made = catalogue.entries().filter(({ identity }) => hold.countOf(identity) > 0n);
    const tile = (kind: string, label: string, paint: string): string => `<button data-key="tile-${kind}" data-add="${kind}" aria-label="Add ${escaped(nameOf(kind))}"><span class="dot" style="background:${paint}"></span><b>${label}</b><small>${powerMarkup(hold.countOf(kind)).replace(/^[\d.]+ × /, '')}</small></button>`;
    write('strip', [...owned.map(({ symbol }) => tile(symbol, symbol, paintOf(symbol))), ...made.map(({ identity, molecule }) => tile(identity, `<span style="font-size:15px">${formulaMarkup(countAtoms(molecule.atoms))}</span>`, INKS.sand))].join('') || `<p>${parts.canMine ? 'The hold is empty. Break an asteroid on the Atoms page.' : 'The hold is empty. Fly up and break asteroids, and their atoms land here. Until then, pick atoms on the Atoms page to see what they would make.'}</p>`);
  };

  const showAtoms = (): void => {
    write('table', ELEMENTS.map((element) => {
      const count = hold.countOf(element.symbol);
      const { power } = scientific(count);
      const full = count ? Math.max(6, (power / FULLEST_POWER) * 100) : 0;
      return `<button data-key="${element.symbol}" data-about="${element.symbol}" aria-pressed="${element.symbol === about}" aria-label="${element.name}" style="${placeInTable(element)};--full:${full}%;--fill:${paintOf(element.symbol)};color:${full > MOSTLY_FULL && isDark(paintOf(element.symbol)) ? INKS.pale : INKS.deep}"><b>${element.symbol}</b><small>${count ? `10<sup>${power}</sup>` : ''}</small></button>`;
    }).join(''));
    const element = elementOf(about);
    const count = hold.countOf(about);
    const outer = element.shells[element.shells.length - 1]!;
    const pairs = mostPairs(element);
    write(
      'about',
      `<div class="symbol">${shellRings(element)}<h2>${element.name}</h2></div><p class="lead">${escaped(notes.get(about) ?? '')}</p><div>${countMarkup(count)}${notationMarkup(count)}</div><dl class="facts"><dt>In the hold</dt><dd>${weightText(gramsOf(count, element.mass))}</dd><dt>One atom weighs</dt><dd>${element.mass} u</dd><dt>Outer electrons</dt><dd>${outer}</dd><dt>Can share</dt><dd>${pairs ? `up to ${pairs} pair${pairs > 1 ? 's' : ''}` : 'nothing'}</dd><dt>Pull on electrons</dt><dd>${element.guessed.includes('pull') ? 'about ' : ''}${element.pull.toFixed(2)}</dd><dt>Radius</dt><dd>${Math.round(element.radii[0]! * 100)} pm</dd></dl><div class="choice"><button class="lab-quiet" data-add="${about}" data-then="jar">Put in the jar</button><button data-meet="${about}">See its pairs</button></div>`,
    );
  };

  const showPairs = (): void => {
    const [a, b] = pair;
    write('pairs', ELEMENTS.map((element) => {
      const meeting = meetingOf(a, element.symbol);
      const paint = meeting ? strengthPaint(meeting.strength) : 'transparent';
      const isChosen = element.symbol === b;
      return `<button data-key="${element.symbol}" data-with="${element.symbol}" aria-pressed="${isChosen}" aria-label="${element.name}" style="${placeInTable(element)};background:${paint};color:${meeting && isDark(paint) ? INKS.pale : INKS.deep}"><b>${element.symbol}</b><small>${meeting ? Math.round(meeting.strength) : ''}</small></button>`;
    }).join(''));
    const [first, second] = [elementOf(a), elementOf(b)];
    const meeting = meetingOf(a, b);
    const best = meeting && assemble(meeting.atoms, { staysWhole: true })[0]!;
    const known = best && names.find(best.identity);
    const counts = best && countAtoms(best.molecule.atoms);
    const isLump = isMetal(first) && isMetal(second);
    const simplest = best && counts ? `<div class="meets">${drawMolecule(best.molecule, settledShape(best.molecule), known?.name ?? 'The simplest molecule')}<div><h3>${known ? escaped(titled(known.name)) : 'No name yet'}</h3><p class="formula">${formulaMarkup(counts)}</p></div></div><p>${isLump ? 'Two metals rarely stop at one molecule: many of them pack into an alloy.' : 'The smallest molecule in which both use every electron they can share.'}</p><div class="choice"><button class="lab-quiet" data-recipe="${formulaParts(counts).map(([symbol, count]) => `${symbol}:${count}`).join(',')}">Make it in the jar</button></div>` : '';
    write('pair', `<h2>${a === b ? `${first.name} with itself` : `${first.name} with ${second.name.toLowerCase()}`}</h2>${meeting ? `<div class="lean">${leanDrawing(first, second, meeting.lean)}</div>` : ''}<p class="lead">${whyText(a, b, meeting)}</p>${meeting ? `<dl class="facts"><dt>One bond holds with</dt><dd>${Math.round(meeting.strength)} kJ/mol</dd><dt>Bond length</dt><dd>${Math.round(meeting.length * 100)} pm</dd></dl>` : ''}${simplest}`);
    write('pairs-note', `Every number is one bond with ${first.name.toLowerCase()}, in kJ/mol. Tap an atom to pair it. Tap the paired atom again to follow it instead.`);
  };

  const showShelf = (): void => {
    const made = catalogue.entries().filter(({ identity }) => hold.countOf(identity) > 0n);
    const named = catalogue.entries().filter(({ known }) => known).length;
    write('shelf-title', made.length ? `${made.length} ${made.length === 1 ? 'molecule' : 'molecules'} made` : 'Nothing made yet');
    write('shelf-note', `${named} of ${names.size.toLocaleString('en')} names on record found so far. Pour a molecule back to join it with others, or take it apart to get its atoms back.`);
    write('jars', made.map(({ identity, molecule, places, title, known }) => {
      const count = hold.countOf(identity);
      const counts = countAtoms(molecule.atoms);
      return `<article><div class="picture">${drawMolecule(molecule, places, escaped(title))}</div><h3>${known ? escaped(title) : 'No name yet'} <span style="font-weight:400">${formulaMarkup(counts)}</span></h3><div>${countMarkup(count)}${notationMarkup(count)}</div><p class="known">${weightText(gramsOf(count, massOf(counts)))}${known?.boils ? `, boils at ${celsiusText(known.boils)}` : ''}</p><div class="acts"><button class="lab-quiet" data-add="${identity}" data-then="jar">Pour in</button><button class="lab-quiet" data-apart="${identity}">Take apart</button></div></article>`;
    }).join(''));
  };

  const showMethod = (): void => {
    write('proof-title', `Checked against ${proof.molecules.toLocaleString('en')} measured molecules: half are within ${proof.middlePercentOff}%, nine in ten within ${proof.ninetyPercentWithin}%`);
    write('proof', proofDrawing(proof));
    const right = proof.built.filter(([, name]) => name).length;
    write('built-title', `${right} of ${proof.built.length} well-known molecules rebuilt correctly from loose atoms`);
    write('built', proof.built.filter(([, name]) => name).map(([, name]) => `<li>${escaped(titled(name!))}</li>`).join(''));
  };

  const show = (): void => {
    isStale = false;
    showPortions();
    showResult();
    showStrip();
    write('says', says);
    if (shown === 'atoms') showAtoms();
    if (shown === 'pairs') showPairs();
    if (shown === 'shelf') showShelf();
    if (shown === 'method') showMethod();
  };
  const refresh = (): void => {
    isStale = true;
  };
  const turnTo = (name: PageName): void => {
    shown = name;
    lab.style.setProperty('--ink', INK_ON[name]);
    lab.querySelectorAll<HTMLElement>('[data-go]').forEach((button) => button.setAttribute('aria-current', String(button.dataset.go === name)));
    refresh();
  };
  const goTo = (name: PageName): void => {
    pages.scrollTo({ left: PAGES.indexOf(name) * pages.clientWidth, behavior: isCalm() ? 'instant' : 'smooth' });
    turnTo(name);
  };
  const add = (kind: string): void => {
    says = bench.change(kind, 1) ? '' : 'The jar is full. Thirty-six atoms is the most one molecule can have here.';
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
      const { act, go, kind, step, add: added, then, join, about: chosen, meet, with: partner, recipe, apart } = button.dataset;
      if (act) acts[act]?.();
      const target = PAGES.find((name) => name === go);
      if (target) goTo(target);
      if (kind && step) says = bench.change(kind, Number(step)) ? '' : 'The jar is full. Thirty-six atoms is the most one molecule can have here.';
      if (added) add(added);
      if (then) goTo('jar');
      if (join) bench.setRules(join === 'whole', bench.celsius());
      if (chosen) about = chosen;
      if (meet) {
        pair = [meet, meet === 'O' ? 'H' : 'O'];
        goTo('pairs');
      }
      if (partner) pair = partner === pair[1] ? [partner, pair[0]] : [pair[0], partner];
      if (recipe) {
        bench.fill(Object.fromEntries(recipe.split(',').map((each) => [each.split(':')[0]!, Number(each.split(':')[1])])));
        goTo('jar');
      }
      if (apart) takeApart(apart);
      refresh();
    },
    { signal },
  );
  const takeApart = (identity: string): void => {
    const molecule = catalogue.moleculeOf(identity);
    const count = hold.countOf(identity);
    if (!molecule || !hold.spend({ [identity]: count })) return;
    hold.addAll(Object.fromEntries(Object.entries(countAtoms(molecule.atoms)).map(([symbol, each]) => [symbol, BigInt(each) * count])));
  };
  find('#lab-power').addEventListener('input', (event) => bench.setPower(Number((event.target as HTMLInputElement).value)), { signal });
  find('#lab-heat').addEventListener('input', (event) => bench.setRules(false, Number((event.target as HTMLInputElement).value)), { signal });
  pages.addEventListener(
    'scroll',
    () => {
      const name = PAGES[Math.round(pages.scrollLeft / Math.max(1, pages.clientWidth))];
      if (name && name !== shown) turnTo(name);
    },
    { signal, passive: true },
  );
  lab.addEventListener(
    'keydown',
    (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      const turn = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      const next = PAGES[PAGES.indexOf(shown) + turn];
      if (!turn || !next) return;
      event.preventDefault();
      goTo(next);
    },
    { signal },
  );

  find('[data-act="close"]').hidden = !parts.onClose;
  part('mine').hidden = !parts.canMine;
  bench.watch(refresh);
  const unwatch = hold.watch(refresh);
  signal.addEventListener('abort', unwatch, { once: true, signal: new AbortController().signal });
  bench.fill(FIRST_RECIPE);
  turnTo('jar');
  pages.focus({ preventScroll: true });
  createJarView(canvas, bench, isCalm, signal).then(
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
      step: bench.step,
      draw: (_, frameSeconds) => {
        if (isStale) show();
        if (pages.scrollLeft < pages.clientWidth) view?.draw(frameSeconds);
      },
    },
    signal,
  );
  return { bench, goTo, draw: () => view?.draw(1) };
}

