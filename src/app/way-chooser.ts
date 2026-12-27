/** @central The gallery of glass tiles that offers the ways of a portal while the being stands before it: every place visited, on either planet, and the portal before this one. It appears and goes with the choosing, shows only the ways there are, sways sideways with the chosen one in the middle, and gives back the one that came to rest there or was pressed. The words that help with portals live here too. */
import { bindGlass, type GlassPanels } from './pictures/glass-panels.ts';
import type { PortalHelp } from './portal-making.ts';
import { bindSway } from './sway.ts';
import { isWay, type Way } from './ways.ts';

const SHOWS_RATE = 7;
const LEAST_SHOWN = 0.02;

export interface ChooserShown {
  readonly isChoosing: boolean;
  readonly offered: readonly Way[];
  readonly chosen: Way | undefined;
  readonly help: PortalHelp;
}

export interface WayChooser {
  readonly show: (shown: ChooserShown, frameSeconds: number) => void;
  readonly strength: () => number;
  readonly glass: GlassPanels['shown'];
}

export function bindWayChooser(page: HTMLElement, pick: (way: Way) => void, press: () => void, signal: AbortSignal): WayChooser {
  const row = page.querySelector<HTMLElement>('#ways');
  const words = page.querySelector<HTMLElement>('#portal');
  if (!row || !words) throw new Error('The page has no place for the ways of a portal.');
  const tiles = [...row.querySelectorAll<HTMLElement>('[data-way]')];
  const { shown: glass } = bindGlass(row);
  let strength = 0;
  let middle = '';
  const pickTile = ({ dataset: { way } }: HTMLElement): void => {
    if (isWay(way)) pick(way);
  };
  const sway = bindSway(row, pickTile, signal);
  row.addEventListener('click', (event) => {
    const tile = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-way]') : null;
    if (tile && !sway.wasDragged()) pickTile(tile);
    tile?.blur();
  }, { signal });
  words.addEventListener('click', () => {
    press();
    words.blur();
  }, { signal });
  const markTiles = ({ offered, chosen }: ChooserShown): void => {
    for (const tile of tiles) {
      const [isHidden, isChosen] = [!offered.some((way) => way === tile.dataset.way), tile.dataset.way === chosen];
      if (tile.hidden !== isHidden) tile.hidden = isHidden;
      if ((tile.getAttribute('aria-pressed') === 'true') !== isChosen) tile.setAttribute('aria-pressed', String(isChosen));
    }
  };
  const keepChosenInTheMiddle = ({ offered, chosen }: ChooserShown): void => {
    const shown = `${offered.join()} ${chosen}`;
    if (shown === middle) return;
    const isSameRow = middle.startsWith(`${offered.join()} `);
    middle = shown;
    const tile = tiles.find(({ dataset }) => dataset.way === chosen);
    if (tile) sway.centre(tile, isSameRow ? 'smooth' : 'instant');
  };
  const say = (help: PortalHelp): void => {
    if (words.dataset.help === help) return;
    words.dataset.help = help;
    if (help !== 'none') words.dataset.shows = help;
  };
  return {
    show: (shown, frameSeconds) => {
      say(shown.help);
      strength += (Number(shown.isChoosing) - strength) * (1 - Math.exp(-SHOWS_RATE * frameSeconds));
      if (!shown.isChoosing && strength < LEAST_SHOWN) strength = 0;
      if (shown.isChoosing) markTiles(shown);
      if (row.hidden !== (strength === 0)) row.hidden = strength === 0;
      if (row.hidden) middle = '';
      else if (shown.isChoosing) keepChosenInTheMiddle(shown);
      if (strength > 0) row.style.opacity = strength.toFixed(3);
    },
    strength: () => strength,
    glass,
  };
}
