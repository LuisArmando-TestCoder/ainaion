/** @central The words and places of the laboratory page. Nothing here moves or decides; laboratory.ts fills it. */
import { BONDING } from '../../engine/matter/index.ts';

export const PAGES = ['jar', 'atoms', 'pairs', 'shelf', 'method'] as const;
export type PageName = (typeof PAGES)[number];
export const PAGE_TITLES: Readonly<Record<PageName, string>> = { jar: 'Jar', atoms: 'Atoms', pairs: 'Pairs', shelf: 'Shelf', method: 'How it knows' };

const page = (name: PageName, inside: string, look = ''): string => `<section class="lab-page ${look}" data-page="${name}" aria-label="${PAGE_TITLES[name]}">${inside}</section>`;

const JAR_PAGE = `
<canvas id="jar-view" aria-label="A glass jar with the molecule turning inside. Drag to turn it."></canvas>
<div class="lab-warning" data-part="flat"></div>
<div class="jar-under">
  <div class="jar-says" data-part="says" role="status"></div>
  <div class="jar-side jar-in">
    <div data-part="portions"></div>
    <div class="dial"><label for="lab-power">One step adds <span data-part="step"></span></label><input id="lab-power" type="range" min="0" max="30" step="1"></div>
    <div>
      <div class="choice" role="group" aria-label="How the atoms join"><button data-join="whole" aria-pressed="true">Hold together</button><button data-join="free" aria-pressed="false">Let go</button></div>
      <p class="known" data-part="join"></p>
      <div class="dial" data-part="heat" hidden><label for="lab-heat">Heat <span data-part="degrees"></span></label><input id="lab-heat" type="range" min="-250" max="6000" step="25"></div>
    </div>
  </div>
  <div class="jar-make"><button class="lab-main" data-act="make">Make it</button><button class="lab-quiet" data-act="rearrange">Another arrangement</button><button class="lab-quiet" data-act="empty">Empty</button></div>
  <div class="jar-side jar-out" data-part="result"></div>
  <div class="strip" data-part="strip" role="group" aria-label="Atoms in the hold"></div>
</div>`;

const ATOMS_PAGE = `
<div class="spread">
  <div class="about" data-part="about"></div>
  <div>
    <div class="table-scroll"><div class="table" data-part="table" role="group" aria-label="Periodic table, filled by how much is in the hold"></div></div>
    <div class="under" data-part="mine" hidden>
      <p><b>Stand-in for the ship.</b> Until it flies out and breaks asteroids itself, break one here. The atoms are what a rock of that size really holds.</p>
      <select id="lab-rock" aria-label="Kind of asteroid"><option value="carbonaceous">Carbon-rich asteroid</option><option value="stony">Stony asteroid</option><option value="metallic">Metal asteroid</option><option value="icy">Icy comet</option></select>
      <select id="lab-size" aria-label="Size of the asteroid"><option value="1">1 m across</option><option value="10" selected>10 m across</option><option value="100">100 m across</option><option value="1000">1 km across</option></select>
      <button class="lab-quiet" data-act="mine">Break it</button>
    </div>
  </div>
</div>`;

const PAIRS_PAGE = `
<div class="spread">
  <div class="about" data-part="pair"></div>
  <div>
    <div class="table-scroll"><div class="table" data-part="pairs" role="group" aria-label="Periodic table, coloured by how strongly each atom holds the chosen one"></div></div>
    <div class="under"><div class="scale"><span>loose</span><i></i><span>tight</span></div><p data-part="pairs-note"></p></div>
  </div>
</div>`;

const SHELF_PAGE = `
<div class="shelf-head"><h2 data-part="shelf-title"></h2><p data-part="shelf-note"></p></div>
<div class="jars" data-part="jars"></div>`;

const METHOD_PAGE = `
<h2>Physics decides, names come after</h2>
<div class="kinds">
  <div><h3>Worked out here</h3><p>Which atoms join, in what arrangement, how strongly they hold, the angles, where the charge leans, what a molecule falls into, and what burning it gives. The search starts from loose atoms every time. No list of molecules is consulted.</p></div>
  <div><h3>Approximated</h3><p>Solving the full quantum equations is too slow for a live page. One formula stands in for them: shared pairs, unequal pull, crowded lone pairs, strained rings. Its ${Object.keys(BONDING).length} constants are the same for every element, and about 900 of the measured molecules below were used to set them. The rest it had never seen. Metals and the bottom two rows are the roughest. With ten or more carbons it can prefer a cage where nature prefers flat rings, and a large jar can stop at a good answer instead of the best.</p></div>
  <div><h3>Measured by people</h3><p>Each atom's mass, size, pull and ionization energy. The names, melting and boiling points, which appear only once physics has made the molecule. What each atom is used for, written by hand. Sources: Pyykkö radii and Allen pull through <a href="https://pypi.org/project/mendeleev/">mendeleev</a>, names and facts through <a href="https://pypi.org/project/chemicals/">chemicals</a> and <a href="https://pubchem.ncbi.nlm.nih.gov/">PubChem</a>.</p></div>
</div>
<div class="proof">
  <div><h3 data-part="proof-title"></h3><div data-part="proof"></div></div>
  <div><h3 data-part="built-title"></h3><ul class="built" data-part="built"></ul></div>
</div>`;

export const LABORATORY = `
<header class="lab-top"><button data-act="close">Close</button><nav aria-label="Pages of the laboratory">${PAGES.map((name) => `<button data-go="${name}">${PAGE_TITLES[name]}</button>`).join('')}</nav></header>
<div class="lab-pages" tabindex="0" data-part="pages">${page('jar', JAR_PAGE)}${page('atoms', ATOMS_PAGE)}${page('pairs', PAIRS_PAGE)}${page('shelf', SHELF_PAGE)}${page('method', METHOD_PAGE, 'method')}</div>`;
