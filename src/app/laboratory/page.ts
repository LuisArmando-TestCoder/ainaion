/** @central The words and places of the laboratory page. Nothing here moves or decides; laboratory.ts fills it. */
import { BONDING, type RockKind } from '../../engine/matter/index.ts';
import { sign, type Sign, signs } from './sign.ts';
import type { SignName } from './signs.ts';

export const PAGES = ['molecule', 'atoms', 'pairs', 'shelf', 'method'] as const;
export type PageName = (typeof PAGES)[number];
export const PAGE_TITLES: Readonly<Record<PageName, string>> = { molecule: 'Molecula', atoms: 'Atomos', pairs: 'Pares', shelf: 'Collection', method: 'Methodo' };

const page = (name: PageName, inside: string): string => `<section class="slide" data-page="${name}" aria-label="${PAGE_TITLES[name]}"><div class="sheet">${inside}</div><div data-part="stops-${name}"><i class="stop"></i></div></section>`;

const DEEDS: readonly Sign[] = [
  { picture: 'make', name: 'Facer lo', does: 'data-act="make"' },
  { picture: 'rearrange', name: 'Rearrangiar', does: 'data-act="rearrange"' },
  { picture: 'empty', name: 'Vacuar', does: 'data-act="empty"' },
];
const JOININGS: readonly Sign[] = [
  { picture: 'whole', name: 'Tener insimul', tells: 'Cata atomo resta in un sol molecula, si possibile.', does: 'data-join="whole" aria-pressed="true"' },
  { picture: 'free', name: 'Lassar libere', tells: 'Le atomos se arrangia como illos vole. Le calor los separa.', does: 'data-join="free" aria-pressed="false"' },
];
const ROCK_SIGNS = { stone: 'Petra', ice: 'Glacie', iron: 'Ferro' } as const satisfies Record<RockKind, string>;
const ROCK_SIZES = { 1: '1 m', 10: '10 m', 100: '100 m', 1000: '1 km' } as const;

const MOLECULE_PAGE = `
<div class="molecule-picture"><canvas id="molecule-view" aria-label="Le molecula in rotation. Trahe pro tornar lo."></canvas><div class="lab-warning" data-part="flat"></div></div>
<div data-glass="card" class="piece title" data-lane="made" data-part="name"></div>
<div data-glass="card" class="piece" data-lane="made">${signs(DEEDS)}</div>
<div data-part="portions"></div>
<div data-glass="card" class="piece dial" data-lane="recipe">${sign({ picture: 'scoop', name: 'Un passo' })}<label for="lab-power">Adde <span data-part="step"></span></label><input id="lab-power" type="range" min="0" max="30" step="1"></div>
<div data-glass="card" class="piece" data-lane="recipe" role="group" aria-label="Como le atomos se uni">${signs(JOININGS)}</div>
<div data-glass="card" class="piece dial" data-lane="recipe" data-part="heat" hidden>${sign({ picture: 'heat', name: 'Calor' })}<label for="lab-heat">A <span data-part="degrees"></span></label><input id="lab-heat" type="range" min="-250" max="6000" step="25"></div>
<div data-part="result"></div>
<p data-glass="pill" class="foot" data-part="says" role="status"></p>
<div data-glass="card" class="strip" data-part="strip" role="group" aria-label="Atomos in le deposito"><div class="slides picker" data-part="picker"></div><div class="count" data-part="picker-count"><button data-pick="-1" aria-label="Atomos precedente">‹</button><span data-part="picked" role="status"></span><button data-pick="1" aria-label="Plus atomos">›</button><div class="progress" data-part="picker-progress" aria-hidden="true"></div></div></div>`;

const table = (part: string, label: string): string => `<div data-glass="card" class="table" data-part="${part}" role="group" aria-label="${label}"></div>`;

const ATOMS_PAGE = `
<div data-glass="card" class="piece title" data-part="atom"></div>
${table('table', 'Tabula periodic. Le linea sub cata atomo cresce con le quantitate in le deposito.')}
<div data-part="about"></div>
<div data-part="mine" hidden>
  <div data-glass="card" class="piece" role="group" aria-label="Typo de asteroide"><p>Rumpe un asteroide, como le nave lo facerea.</p>${signs(Object.entries(ROCK_SIGNS).map(([kind, name]) => ({ picture: kind as RockKind, name, does: `data-rock="${kind}" aria-pressed="false"` })))}</div>
  <div data-glass="card" class="piece" role="group" aria-label="Dimension del asteroide">${signs(Object.entries(ROCK_SIZES).map(([metres, name]) => ({ picture: `rock-${metres}` as SignName, name, does: `data-across="${metres}" aria-pressed="false"` })))}</div>
  <div data-glass="card" class="piece">${signs([{ picture: 'break', name: 'Rumper lo', does: 'data-act="mine"' }])}</div>
</div>`;

const PAIRS_PAGE = `
<div data-glass="card" class="piece title" data-part="meeting"></div>
${table('pairs', 'Tabula periodic. Le linea sub cata atomo cresce con le fortia con que illo tene le atomo eligite.')}
<div data-part="pair"></div>
<p data-glass="card" class="piece" data-part="pairs-note"></p>`;

const SHELF_PAGE = `
<div data-glass="card" class="piece title"><h1 data-part="shelf-title"></h1></div>
<p data-glass="card" class="piece" data-part="shelf-note"></p>
<div data-part="shelved"></div>`;

const told = (picture: SignName, title: string, [first, second]: readonly [string, string]): string => `<div data-glass="card" class="piece told">${sign({ picture, name: '' })}<div><h2>${title}</h2><p>${first}</p></div></div><div data-glass="card" class="piece"><p>${second}</p></div>`;

const METHOD_PAGE = `
<div data-glass="card" class="piece title"><h1>Le physica decide, le nomines veni postea</h1></div>
${told('computed', 'Calculate hic', ['Qual atomos se uni, como, con que fortia, a que angulos, e que da le combustion.', 'Cata recerca comencia con atomos libere. Le moleculas ben cognoscite, que le atomos libere trova rarmente, es scribite in avantia e offerite juxta lo que le recerca trova.'])}
${told('named', 'Nominate per le regulas', [
  'Construite del structura per le <a href="https://iupac.qmul.ac.uk/BlueBook/">regulas IUPAC de 2013</a> e postea vertite in interlingua. Ubi le regulas non attinge, le nomine da solmente le composition, e lo dice.',
  'Un programma independente, <a href="https://github.com/dan2097/opsin">OPSIN</a>, ha retornate plus de 4,000 de iste nomines, in lor forma anglese, a structuras como verification.',
])}
${told('approximated', 'Approximate', [
  `Le equationes quantic complete es troppo lente pro un pagina vive. Un formula con ${Object.keys(BONDING).length} constantes, le mesmes pro cata elemento, los reimplacia. Circa 900 moleculas mesurate los ha fixate.`,
  'Le minus exacte pro metallos, le duo ultime lineas e grande mixturas. Con dece o plus carbones illo pote preferer un cavia ubi le natura prefere anellos platte.',
])}
${told('measured', 'Mesurate per humanos', [
  "Le massa, dimension, attraction e energia de ionisation de cata atomo. Nomines commun, punctos de fusion e de ebullition. Le usos del atomos, scribite a mano.",
  'De <a href="https://pypi.org/project/mendeleev/">mendeleev</a>, <a href="https://pypi.org/project/chemicals/">chemicals</a> e <a href="https://pubchem.ncbi.nlm.nih.gov/">PubChem</a>.',
])}
<div data-part="proof"></div>
<div data-part="built"></div>`;

export const LABORATORY = `
<div class="slides" tabindex="0" data-part="pages">${page('molecule', MOLECULE_PAGE)}${page('atoms', ATOMS_PAGE)}${page('pairs', PAIRS_PAGE)}${page('shelf', SHELF_PAGE)}${page('method', METHOD_PAGE)}</div>
<button data-glass="pill" class="lab-close" data-act="close" data-picture="close"><span>Clauder</span></button>
<div data-glass="pill" class="lab-count count" role="group" aria-label="Partes de iste pagina"><button data-turn="-1" aria-label="Parte precedente">‹</button><span data-part="count" role="status"></span><button data-turn="1" aria-label="Parte sequente">›</button><div class="progress" data-part="progress" aria-hidden="true"></div></div>
<nav data-glass="pill" class="slide-names" aria-label="Paginas del laboratorio">${PAGES.map((name) => `<button data-go="${name}" data-picture="${name}"><span>${PAGE_TITLES[name]}</span></button>`).join('')}</nav>`;
