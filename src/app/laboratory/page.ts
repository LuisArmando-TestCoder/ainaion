/** @central The words and places of the laboratory page. Nothing here moves or decides; laboratory.ts fills it. */
import { BONDING } from '../../engine/matter/index.ts';

export const PAGES = ['molecule', 'atoms', 'pairs', 'shelf', 'method'] as const;
export type PageName = (typeof PAGES)[number];
export const PAGE_TITLES: Readonly<Record<PageName, string>> = { molecule: 'Molecule', atoms: 'Atoms', pairs: 'Pairs', shelf: 'Shelf', method: 'Method' };
export type Views = Readonly<Record<PageName, string>>;

const page = (name: PageName, inside: string): string => `<section class="slide" data-page="${name}" aria-label="${PAGE_TITLES[name]}"><img class="lab-view" data-view="${name}" alt="" decoding="async"><div class="sheet">${inside}</div></section>`;

const MOLECULE_PAGE = `
<div class="molecule-picture"><canvas id="molecule-view" aria-label="The molecule, turning. Drag to turn it."></canvas><div class="lab-warning" data-part="flat"></div></div>
<div class="molecule-text">
  <div class="molecule-made">
    <div class="title"><div data-part="name"></div><button data-act="make">Make it</button><button data-act="rearrange">Rearrange</button><button data-act="empty">Empty</button></div>
    <div class="molecule-facts" data-part="result"></div>
  </div>
  <div class="molecule-recipe">
    <div data-part="portions"></div>
    <div class="dial"><label for="lab-power">One step adds <span data-part="step"></span></label><input id="lab-power" type="range" min="0" max="30" step="1"></div>
    <div class="choice" role="group" aria-label="How the atoms join"><button data-join="whole" aria-pressed="true">Hold together</button><button data-join="free" aria-pressed="false">Let go</button></div>
    <p data-part="join"></p>
    <div class="dial" data-part="heat" hidden><label for="lab-heat">Heat <span data-part="degrees"></span></label><input id="lab-heat" type="range" min="-250" max="6000" step="25"></div>
  </div>
</div>
<p class="foot" data-part="says" role="status"></p>
<div class="strip" data-part="strip" role="group" aria-label="Atoms in the hold"></div>`;

const table = (part: string, label: string): string => `<div class="table-room"><div class="table" data-part="${part}" role="group" aria-label="${label}"></div></div>`;

const ATOMS_PAGE = `
<div class="title" data-part="atom"></div>
<div class="chart">
  ${table('table', 'Periodic table. The line under each atom grows with how much is in the hold.')}
  <div class="under" data-part="mine" hidden>
    <p>Stand-in for the ship. Break an asteroid and take what a rock of that size really holds.</p>
    <select id="lab-rock" aria-label="Kind of asteroid"><option value="stone" selected>Stony asteroid</option><option value="ice">Ice asteroid</option><option value="iron">Iron asteroid</option></select>
    <select id="lab-size" aria-label="Size of the asteroid"><option value="1">1 m across</option><option value="10" selected>10 m across</option><option value="100">100 m across</option><option value="1000">1 km across</option></select>
    <button data-act="mine">Break it</button>
  </div>
</div>
<div class="about" data-part="about"></div>`;

const PAIRS_PAGE = `
<div class="title" data-part="meeting"></div>
<div class="chart">${table('pairs', 'Periodic table. The line under each atom grows with how strongly it holds the chosen one.')}<p class="under" data-part="pairs-note"></p></div>
<div class="about" data-part="pair"></div>`;

const SHELF_PAGE = `
<div class="title"><h1 data-part="shelf-title"></h1></div>
<p class="lead" data-part="shelf-note"></p>
<div class="shelved" data-part="shelved"></div>`;

const METHOD_PAGE = `
<div class="title"><h1>Physics decides, names come after</h1></div>
<div class="columns">
  <section><h2>Worked out here</h2><p>Which atoms join, in what arrangement, how strongly they hold, the angles, where the charge leans, what a molecule falls into, and what burning it gives. The search starts from loose atoms every time. No list of molecules is consulted.</p></section>
  <section><h2>Named by the rules</h2><p>Scientific names follow the <a href="https://iupac.qmul.ac.uk/BlueBook/">IUPAC recommendations of 2013</a>: find the most senior group, the parent chain or ring, number it, and name the rest as prefixes. Salts and acids have rules of their own. Each name is built from the structure on the page and never looked up. Where these rules do not reach, as with large fused rings or charges held inside a molecule, the name gives only its composition, and says so. An independent program, <a href="https://github.com/dan2097/opsin">OPSIN</a>, turned more than 4,000 names from here back into structures as a check.</p></section>
  <section><h2>Approximated</h2><p>Solving the full quantum equations is too slow for a live page. One formula stands in for them: shared pairs, unequal pull, crowded lone pairs, strained rings. Its ${Object.keys(BONDING).length} constants are the same for every element, and about 900 of the measured molecules below were used to set them. The rest it had never seen. Metals and the bottom two rows are the roughest. With ten or more carbons it can prefer a cage where nature prefers flat rings, and a large mix can stop at a good answer instead of the best.</p></section>
  <section><h2>Measured by people</h2><p>Each atom's mass, size, pull and ionization energy. The common names, melting and boiling points, which appear only once physics has made the molecule. What each atom is used for, written by hand. Sources: Pyykkö radii and Allen pull through <a href="https://pypi.org/project/mendeleev/">mendeleev</a>, names and facts through <a href="https://pypi.org/project/chemicals/">chemicals</a> and <a href="https://pubchem.ncbi.nlm.nih.gov/">PubChem</a>.</p></section>
</div>
<div class="proof">
  <section><h2 data-part="proof-title"></h2><div data-part="proof"></div></section>
  <section><h2 data-part="built-title"></h2><ul class="built" data-part="built"></ul></section>
</div>`;

export const LABORATORY = `
<div class="slides" tabindex="0" data-part="pages">${page('molecule', MOLECULE_PAGE)}${page('atoms', ATOMS_PAGE)}${page('pairs', PAIRS_PAGE)}${page('shelf', SHELF_PAGE)}${page('method', METHOD_PAGE)}</div>
<button class="lab-close" data-act="close">Close</button>
<nav class="slide-names" aria-label="Pages of the laboratory">${PAGES.map((name) => `<button data-go="${name}">${PAGE_TITLES[name]}</button>`).join('')}</nav>`;
