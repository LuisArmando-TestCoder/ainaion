/** @central The words and places of the laboratory page. Nothing here moves or decides; laboratory.ts fills it. */
import { BONDING, BUILT_BY_LIFE, type RockKind } from '../../engine/matter/index.ts';
import { sign, type Sign, signs } from './sign.ts';
import type { SignName } from './signs.ts';

export const PAGES = ['molecule', 'atoms', 'pairs', 'shelf', 'method'] as const;
export type PageName = (typeof PAGES)[number];
export const PAGE_TITLES: Readonly<Record<PageName, string>> = { molecule: 'Molecule', atoms: 'Atoms', pairs: 'Pairs', shelf: 'Shelf', method: 'Method' };

const page = (name: PageName, inside: string): string => `<section class="slide" data-page="${name}" aria-label="${PAGE_TITLES[name]}"><div class="sheet">${inside}</div><div data-part="stops-${name}"><i class="stop"></i></div></section>`;

const DEEDS: readonly Sign[] = [
  { picture: 'make', name: 'Make it', does: 'data-act="make"' },
  { picture: 'rearrange', name: 'Rearrange', does: 'data-act="rearrange"' },
  { picture: 'empty', name: 'Empty', does: 'data-act="empty"' },
];
const JOININGS: readonly Sign[] = [
  { picture: 'whole', name: 'Hold together', tells: 'Every atom stays in one molecule, if it can.', does: 'data-join="whole" aria-pressed="true"' },
  { picture: 'free', name: 'Let go', tells: 'Atoms settle however they like. Heat pulls them apart.', does: 'data-join="free" aria-pressed="false"' },
];
const ROCK_SIGNS = { stone: 'Stone', ice: 'Ice', iron: 'Iron' } as const satisfies Record<RockKind, string>;
const ROCK_SIZES = { 1: '1 m', 10: '10 m', 100: '100 m', 1000: '1 km' } as const;

const MOLECULE_PAGE = `
<div class="molecule-picture"><canvas id="molecule-view" aria-label="The molecule, turning. Drag to turn it."></canvas><div class="lab-warning" data-part="flat"></div></div>
<div data-glass="card" class="piece title" data-lane="made" data-part="name"></div>
<div data-glass="card" class="piece" data-lane="made">${signs(DEEDS)}</div>
<div data-part="portions"></div>
<div data-glass="card" class="piece dial" data-lane="recipe">${sign({ picture: 'scoop', name: 'One step' })}<label for="lab-power">Adds <span data-part="step"></span></label><input id="lab-power" type="range" min="0" max="30" step="1"></div>
<div data-glass="card" class="piece" data-lane="recipe" role="group" aria-label="How the atoms join">${signs(JOININGS)}</div>
<div data-glass="card" class="piece dial" data-lane="recipe" data-part="heat" hidden>${sign({ picture: 'heat', name: 'Heat' })}<label for="lab-heat">It is <span data-part="degrees"></span></label><input id="lab-heat" type="range" min="-250" max="6000" step="25"></div>
<div data-part="result"></div>
<p data-glass="pill" class="foot" data-part="says" role="status"></p>
<div data-glass="card" class="strip" data-part="strip" role="group" aria-label="Atoms in the hold"><div class="slides picker" data-part="picker"></div><div class="count" data-part="picker-count"><button data-pick="-1" aria-label="Previous atoms">←</button><span data-part="picked" role="status"></span><button data-pick="1" aria-label="More atoms">→</button><div class="progress" data-part="picker-progress" aria-hidden="true"></div></div></div>`;

const table = (part: string, label: string): string => `<div data-glass="card" class="table" data-part="${part}" role="group" aria-label="${label}"></div>`;

const ATOMS_PAGE = `
<div data-glass="card" class="piece title" data-part="atom"></div>
${table('table', 'Periodic table. The line under each atom grows with how much is in the hold.')}
<div data-part="about"></div>
<div data-part="mine" hidden>
  <div data-glass="card" class="piece" role="group" aria-label="Kind of asteroid"><p>Break an asteroid, as the ship would.</p>${signs(Object.entries(ROCK_SIGNS).map(([kind, name]) => ({ picture: kind as RockKind, name, does: `data-rock="${kind}" aria-pressed="false"` })))}</div>
  <div data-glass="card" class="piece" role="group" aria-label="Size of the asteroid">${signs(Object.entries(ROCK_SIZES).map(([metres, name]) => ({ picture: `rock-${metres}` as SignName, name, does: `data-across="${metres}" aria-pressed="false"` })))}</div>
  <div data-glass="card" class="piece">${signs([{ picture: 'break', name: 'Break it', does: 'data-act="mine"' }])}</div>
</div>`;

const PAIRS_PAGE = `
<div data-glass="card" class="piece title" data-part="meeting"></div>
${table('pairs', 'Periodic table. The line under each atom grows with how strongly it holds the chosen one.')}
<div data-part="pair"></div>
<p data-glass="card" class="piece" data-part="pairs-note"></p>`;

const SHELF_PAGE = `
<div data-glass="card" class="piece title"><h1 data-part="shelf-title"></h1></div>
<p data-glass="card" class="piece" data-part="shelf-note"></p>
<div data-part="shelved"></div>`;

const told = (picture: SignName, title: string, [first, second]: readonly [string, string]): string => `<div data-glass="card" class="piece told">${sign({ picture, name: '' })}<div><h2>${title}</h2><p>${first}</p></div></div><div data-glass="card" class="piece"><p>${second}</p></div>`;

const METHOD_PAGE = `
<div data-glass="card" class="piece title"><h1>Physics decides, names come after</h1></div>
${told('computed', 'Worked out here', ['Which atoms join, how, how strongly, at what angles, and what burning gives.', `Every search starts from loose atoms. Only what living things build is written down beforehand, since loose atoms would almost never find it: ${BUILT_BY_LIFE.map(({ name }) => name).join(', ')}.`])}
${told('named', 'Named by the rules', [
  'Built from the structure by the <a href="https://iupac.qmul.ac.uk/BlueBook/">IUPAC rules of 2013</a>, never looked up. Where they do not reach, the name gives only the composition, and says so.',
  'An independent program, <a href="https://github.com/dan2097/opsin">OPSIN</a>, turned over 4,000 of these names back into structures as a check.',
])}
${told('approximated', 'Approximated', [
  `The full quantum equations are too slow for a live page. One formula with ${Object.keys(BONDING).length} constants, the same for every element, stands in. About 900 measured molecules set them.`,
  'Roughest for metals, the bottom two rows and large mixes. With ten or more carbons it can prefer a cage where nature prefers flat rings.',
])}
${told('measured', 'Measured by people', [
  "Each atom's mass, size, pull and ionization energy. Common names, melting and boiling points. What atoms are used for, written by hand.",
  'From <a href="https://pypi.org/project/mendeleev/">mendeleev</a>, <a href="https://pypi.org/project/chemicals/">chemicals</a> and <a href="https://pubchem.ncbi.nlm.nih.gov/">PubChem</a>.',
])}
<div data-part="proof"></div>
<div data-part="built"></div>`;

export const LABORATORY = `
<div class="slides" tabindex="0" data-part="pages">${page('molecule', MOLECULE_PAGE)}${page('atoms', ATOMS_PAGE)}${page('pairs', PAIRS_PAGE)}${page('shelf', SHELF_PAGE)}${page('method', METHOD_PAGE)}</div>
<button data-glass="pill" class="lab-close" data-act="close" data-picture="close"><span>Close</span></button>
<div data-glass="pill" class="lab-count count" role="group" aria-label="Slides of this page"><button data-turn="-1" aria-label="Previous slide">←</button><span data-part="count" role="status"></span><button data-turn="1" aria-label="Next slide">→</button><div class="progress" data-part="progress" aria-hidden="true"></div></div>
<nav data-glass="pill" class="slide-names" aria-label="Pages of the laboratory">${PAGES.map((name) => `<button data-go="${name}" data-picture="${name}"><span>${PAGE_TITLES[name]}</span></button>`).join('')}</nav>`;
