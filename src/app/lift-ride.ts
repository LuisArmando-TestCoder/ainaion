/** @central The ride in the lift of the palace, from the side of the person. Each step moves the lift, and the ground of the palace tells the physics how far its floor moved, so whoever stands in the cab goes along. While somebody is aboard the page lists the floors, and a press or the key with the number of the floor sends the cab there. Without a palace nothing of this happens. */
import type { Restore, Vec3 } from '../engine/math/index.ts';
import { aboard, type Airship, type AirshipLift, type LiftShown, type PlanetRecipe } from '../engine/world/index.ts';

export interface RideParts {
  readonly page: HTMLElement;
  readonly palace: PlanetRecipe['airship'];
  readonly seed: number;
  readonly isFree: () => boolean;
}

export interface LiftRide {
  readonly step: (feet: Vec3, seconds: number) => void;
  readonly shown: (blend: number) => LiftShown | undefined;
  readonly keep: () => Restore;
}

const NO_RIDE: LiftRide = { step: () => undefined, shown: () => undefined, keep: () => () => undefined };
const FLOOR_KEY = /^(?:Digit|Numpad)([1-9])$/;

export function createLiftRide({ page, palace, seed, isFree }: RideParts, signal: AbortSignal): LiftRide {
  const list = page.querySelector<HTMLElement>('#lift');
  if (!list) throw new Error('The page has no place for the floors of the lift.');
  if (!palace) return NO_RIDE;
  const floors = [...list.querySelectorAll<HTMLElement>('[data-stop]')];
  const [ship, lift]: readonly [Airship, AirshipLift] = [palace.airshipOf(seed), palace.liftOf(seed)];
  const choose = (floor: HTMLElement | undefined): void => {
    if (floor && !list.hidden) lift.rideTo(Number(floor.dataset.stop));
  };
  list.addEventListener('click', ({ target }) => {
    const floor = target instanceof HTMLElement ? target.closest<HTMLElement>('[data-stop]') : null;
    choose(floor ?? undefined);
    floor?.blur();
  }, { signal });
  window.addEventListener('keydown', ({ code }) => {
    const key = FLOOR_KEY.exec(code);
    if (key) choose(floors[Number(key[1]) - 1]);
  }, { signal });
  const showFloors = (isRiding: boolean): void => {
    if (list.hidden === isRiding) list.hidden = !isRiding;
    if (!isRiding) return;
    for (const floor of floors) {
      const isNext = String(Number(floor.dataset.stop) === lift.goesTo());
      if (floor.getAttribute('aria-pressed') !== isNext) floor.setAttribute('aria-pressed', isNext);
    }
  };
  return {
    step: (feet, seconds) => {
      const spot = aboard(ship, feet);
      const isRiding = isFree() && lift.isAboard(spot);
      lift.step(isFree() ? [spot] : [], seconds);
      showFloors(isRiding);
    },
    shown: lift.shown,
    keep: lift.keep,
  };
}
