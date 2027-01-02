/** @central The menu on the page. It lays every option out on slides, opens on the places of the planet the being stands on, turns clicks and keys into actions, and says whether it is open. How the world slows and splits into colours while it is open is decided by menu-motion.ts. */
import { type BodyName, type Garment, isBodyName, isGarment } from '../engine/body/index.ts';
import { type CheatHour, type CheatPlace, isCheatHour, isCheatPlace } from './cheats.ts';
import { bindPictures, type LivePictures, type PictureGroups } from './pictures/live-pictures.ts';
import { bindGrids } from './pictures/picture-grid.ts';
import type { Reached } from './far-lands.ts';
import { isPlanetName, type PlanetName } from './planets.ts';
import { showPlanet } from './planet-switch.ts';
import { bindSlides } from './slides.ts';

export const MENU_KEYS = ['Escape', 'Backquote'] as const;
export const SWITCHES = ['sprint', 'wind', 'rays', 'eyes', 'sound', 'speed', 'streaks', 'company'] as const;
export type Switch = (typeof SWITCHES)[number];
const SWITCH_KEYS: Readonly<Record<string, Switch>> = { KeyV: 'eyes', KeyM: 'sound', KeyP: 'speed' };
const TOLD: Readonly<Record<Exclude<Reached, 'there'>, string>> = { nowhere: 'Nulle in le vicinitate', awaited: 'Attende, iste mundo ancora nasce' };

export interface MenuActions {
  readonly isMissing: (place: string | undefined) => boolean;
  readonly planetHere: () => PlanetName;
  readonly goTo: (place: CheatPlace) => Reached;
  readonly setHour: (hour: CheatHour) => void;
  readonly restart: () => void;
  readonly openLaboratory: () => void;
  readonly openClassroom: () => boolean;
  readonly visitNearest: () => Reached;
  readonly wear: (body: BodyName) => void;
  readonly put: (garment: Garment, isOn: boolean) => void;
  readonly turn: Readonly<Record<Switch, (isOn: boolean) => void>>;
}

export interface MenuPanel {
  readonly isOpen: () => boolean;
  readonly open: () => void;
  readonly close: () => void;
  readonly press: (name: Switch, isOn: boolean) => void;
  readonly wear: (body: BodyName) => void;
  readonly put: (garment: Garment, isOn: boolean) => void;
  readonly pressed: () => Readonly<Record<Switch, boolean>>;
  readonly paint: LivePictures['paint'];
}

const isSwitch = (name: string | undefined): name is Switch => SWITCHES.some((each) => each === name);

export function bindMenu(page: HTMLElement, pictured: PictureGroups, actions: MenuActions, isListening: () => boolean, signal: AbortSignal): MenuPanel {
  const part = <Found extends HTMLElement>(selector: string): Found => {
    const found = page.querySelector<Found>(selector);
    if (!found) throw new Error(`The page has no ${selector}.`);
    return found;
  };
  const menu = part('#menu');
  const status = part('[data-status]');
  const isCalm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const tile of menu.querySelectorAll<HTMLElement>('[data-place]')) if (actions.isMissing(tile.dataset.place)) tile.remove();
  const pictures = bindPictures(page, pictured, isCalm, signal);
  const grids = bindGrids(menu, signal);

  const isOpen = (): boolean => page.dataset.menu === 'open';
  const names = [...page.querySelectorAll<HTMLElement>('[data-slide]')];
  const slides = bindSlides({ track: part('[data-slides]'), names, isShown: isOpen, isCalm, lengths: () => names.map(({ hidden }) => Number(!hidden)) }, signal);
  const turnToPlanet = (planet: PlanetName): void => {
    showPlanet(menu, planet);
    grids.refit();
    slides.settle();
  };
  const show = (open: boolean): void => {
    page.dataset.menu = open ? 'open' : 'closed';
    menu.inert = !open;
    if (open) {
      turnToPlanet(actions.planetHere());
      menu.focus({ preventScroll: true });
    }
    else {
      status.textContent = '';
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
  };
  const press = (name: Switch, isOn: boolean): void => {
    part(`[data-cheat=${name}]`).setAttribute('aria-pressed', String(isOn));
    actions.turn[name](isOn);
  };
  const wear = (body: BodyName): void => {
    for (const button of menu.querySelectorAll<HTMLElement>('[data-body]')) button.setAttribute('aria-pressed', String(button.dataset.body === body));
    actions.wear(body);
  };
  const put = (garment: Garment, isOn: boolean): void => {
    menu.querySelector(`[data-garment=${garment}]`)?.setAttribute('aria-pressed', String(isOn));
    actions.put(garment, isOn);
  };
  const isPressed = (name: Switch): boolean => part(`[data-cheat=${name}]`).getAttribute('aria-pressed') === 'true';
  const pressed = (): Readonly<Record<Switch, boolean>> => ({ sprint: isPressed('sprint'), wind: isPressed('wind'), rays: isPressed('rays'), eyes: isPressed('eyes'), sound: isPressed('sound'), speed: isPressed('speed'), streaks: isPressed('streaks'), company: isPressed('company') });
  const flip = (name: Switch): void => press(name, !isPressed(name));
  const answer = (reached: Reached): void => {
    if (reached === 'there') show(false);
    else status.textContent = TOLD[reached];
  };

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat || event.defaultPrevented || !isListening()) return;
      if (MENU_KEYS.some((key) => key === event.code)) show(!isOpen());
      const name = SWITCH_KEYS[event.code];
      if (name) flip(name);
    },
    { signal },
  );
  menu.addEventListener(
    'click',
    (event) => {
      const button = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('button') : null;
      if (!button) return;
      const { place, hour, cheat, act, closes, world, body, garment } = button.dataset;
      if (isPlanetName(world)) turnToPlanet(world);
      if (isBodyName(body)) wear(body);
      if (isGarment(garment)) put(garment, button.getAttribute('aria-pressed') !== 'true');
      if (isCheatPlace(place)) answer(actions.goTo(place));
      if (isCheatHour(hour)) actions.setHour(hour);
      if (isSwitch(cheat)) flip(cheat);
      if (act === 'resume' || closes !== undefined) show(false);
      if (act === 'restart') actions.restart();
      if (act === 'classroom') answer(actions.openClassroom() ? 'there' : 'nowhere');
      if (act === 'visit') answer(actions.visitNearest());
      if (act === 'laboratory') {
        show(false);
        actions.openLaboratory();
      }
    },
    { signal },
  );
  show(false);
  return { isOpen, open: () => show(true), close: () => show(false), press, wear, put, pressed, paint: pictures.paint };
}
