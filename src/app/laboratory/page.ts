/** @central The words and places of the laboratory page. Nothing here moves or decides; laboratory.ts fills it. */
import { BONDING } from '../../engine/matter/index.ts';

export const PAGES = ['molecule', 'atoms', 'pairs', 'shelf', 'method'] as const;
export type PageName = (typeof PAGES)[number];
export const PAGE_TITLES: Readonly<Record<PageName, string>> = { molecule: 'Molecule', atoms: 'Atoms', pairs: 'Pairs', shelf: 'Shelf', method: 'Method' };

const page = (name: PageName, inside: string): string => `<section class="slide" data-page="${name}" aria-label="${PAGE_TITLES[name]}"><div class="sheet">${inside}</div><div data-part="stops-${name}"><i class="stop"></i></div></section>`;

const MOLECULE_PAGE = `
<div class="molecule-picture"><canvas id="molecule-view" aria-label="The molecule, turning. Drag to turn it."></canvas><div class="lab-warning" data-part="flat"></div></div>
<div class="piece title" data-lane="made" data-part="name"></div>
<div class="piece title acts" data-lane="made"><button data-act="make">Make it</button><button data-act="rearrange">Rearrange</button><button data-act="empty">Empty</button></div>
<div data-part="portions"></div>
<div class="piece dial" data-lane="recipe"><label for="lab-power">One step adds <span data-part="step"></span></label><input id="lab-power" type="range" min="0" max="30" step="1"></div>
<div class="piece" data-lane="recipe"><div class="choice" role="group" aria-label="How the atoms join"><button data-join="whole" aria-pressed="true">Hold together</button><button data-join="free" aria-pressed="false">Let go</button></div><p data-part="join"></p></div>
<div class="piece dial" data-lane="recipe" data-part="heat" hidden><label for="lab-heat">Heat <span data-part="degrees"></span></label><input id="lab-heat" type="range" min="-250" max="6000" step="25"></div>
<div data-part="result"></div>
<p class="foot" data-part="says" role="status"></p>
<div class="strip" data-part="strip" role="group" aria-label="Atoms in the hold"><div class="slides picker" data-part="picker"></div><div class="count" data-part="picker-count"><button data-pick="-1" aria-label="Previous atoms">←</button><span data-part="picked" role="status"></span><button data-pick="1" aria-label="More atoms">→</button><div class="progress" data-part="picker-progress" aria-hidden="true"></div></div></div>`;

const table = (part: string, label: string): string => `<div class="table" data-part="${part}" role="group" aria-label="${label}"></div>`;

const ATOMS_PAGE = `
<div class="piece title" data-part="atom"></div>
${table('table', 'Periodic table. The line under each atom grows with how much is in the hold.')}
<div data-part="about"></div>
<div class="piece under" data-part="mine" hidden>
  <p>Stand-in for the ship. Break an asteroid and take what a rock of that size really holds.</p>
  <select id="lab-rock" aria-label="Kind of asteroid"><option value="stone" selected>Stony asteroid</option><option value="ice">Ice asteroid</option><option value="iron">Iron asteroid</option></select>
  <select id="lab-size" aria-label="Size of the asteroid"><option value="1">1 m across</option><option value="10" selected>10 m across</option><option value="100">100 m across</option><option value="1000">1 km across</option></select>
  <button data-act="mine">Break it</button>
</div>`;

const PAIRS_PAGE = `
<div class="piece title" data-part="meeting"></div>
${table('pairs', 'Periodic table. The line under each atom grows with how strongly it holds the chosen one.')}
<div data-part="pair"></div>
<p class="piece" data-part="pairs-note"></p>`;

const SHELF_PAGE = `
<div class="piece title"><h1 data-part="shelf-title"></h1></div>
<p class="piece" data-part="shelf-note"></p>
<div data-part="shelved"></div>`;

const told = (title: string, paragraphs: readonly string[]): string => paragraphs.map((paragraph, index) => `<div class="piece">${index ? '' : `<h2>${title}</h2>`}<p>${paragraph}</p></div>`).join('');

const METHOD_PAGE = `
<div class="piece title"><h1>Physics decides, names come after</h1></div>
${told('Worked out here', [
  'Which atoms join, in what arrangement, how strongly they hold, the angles, where the charge leans, what a molecule falls into, and what burning it gives.',
  'The search starts from loose atoms every time. No list of molecules is consulted.',
])}
${told('Named by the rules', [
  'Scientific names follow the <a href="https://iupac.qmul.ac.uk/BlueBook/">IUPAC recommendations of 2013</a>: find the most senior group, the parent chain or ring, number it, and name the rest as prefixes. Salts and acids have rules of their own.',
  'Each name is built from the structure on the page and never looked up. Where these rules do not reach, as with large fused rings or charges held inside a molecule, the name gives only its composition, and says so.',
  'An independent program, <a href="https://github.com/dan2097/opsin">OPSIN</a>, turned more than 4,000 names from here back into structures as a check.',
])}
${told('Approximated', [
  'Solving the full quantum equations is too slow for a live page. One formula stands in for them: shared pairs, unequal pull, crowded lone pairs, strained rings.',
  `Its ${Object.keys(BONDING).length} constants are the same for every element, and about 900 of the measured molecules below were used to set them. The rest it had never seen.`,
  'Metals and the bottom two rows are the roughest. With ten or more carbons it can prefer a cage where nature prefers flat rings, and a large mix can stop at a good answer instead of the best.',
])}
${told('Measured by people', [
  "Each atom's mass, size, pull and ionization energy. The common names, melting and boiling points, which appear only once physics has made the molecule. What each atom is used for, written by hand.",
  'Sources: Pyykkö radii and Allen pull through <a href="https://pypi.org/project/mendeleev/">mendeleev</a>, names and facts through <a href="https://pypi.org/project/chemicals/">chemicals</a> and <a href="https://pubchem.ncbi.nlm.nih.gov/">PubChem</a>.',
])}
<div data-part="proof"></div>
<div data-part="built"></div>`;

export const LABORATORY = `
<div class="slides" tabindex="0" data-part="pages">${page('molecule', MOLECULE_PAGE)}${page('atoms', ATOMS_PAGE)}${page('pairs', PAIRS_PAGE)}${page('shelf', SHELF_PAGE)}${page('method', METHOD_PAGE)}</div>
<button class="lab-close" data-act="close">Close</button>
<div class="lab-count count" role="group" aria-label="Slides of this page"><button data-turn="-1" aria-label="Previous slide">←</button><span data-part="count" role="status"></span><button data-turn="1" aria-label="Next slide">→</button><div class="progress" data-part="progress" aria-hidden="true"></div></div>
<nav class="slide-names" aria-label="Pages of the laboratory">${PAGES.map((name) => `<button data-go="${name}">${PAGE_TITLES[name]}</button>`).join('')}</nav>`;
