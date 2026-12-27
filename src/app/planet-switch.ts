/** @central Which planet the menu shows. Whatever carries data-planet belongs to that planet alone and is away while the other one is shown; whatever has none belongs to both. The buttons with data-world turn from one planet to the other. A new place needs only its data-planet in the page. */
import type { PlanetName } from './planets.ts';

export function showPlanet(menu: ParentNode, planet: PlanetName): void {
  for (const element of menu.querySelectorAll<HTMLElement>('[data-planet]')) element.hidden = element.dataset.planet !== planet;
  for (const button of menu.querySelectorAll<HTMLElement>('[data-world]')) button.setAttribute('aria-pressed', String(button.dataset.world === planet));
}
