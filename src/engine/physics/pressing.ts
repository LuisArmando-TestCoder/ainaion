/** @central What presses on a walking body from outside the ground it stands on, such as the people it runs into. Whoever knows of it says how far the body has to give way, and the body steps aside as fast as it walks, over ground it could step on, with its feet and balance following as they always do. It also tells how far it has been pressed in all, so that a push that was followed is not asked for twice. */
import { add, sub, type Vec3 } from '../math/vec3.ts';
import { easedAside } from './body-room.ts';
import type { Ground, WalkerState } from './walker.ts';

const UNPRESSED: Vec3 = [0, 0, 0];

export interface Pressing {
  readonly press: (push: Vec3) => void;
  readonly hold: (walker: WalkerState, ground: Ground, seconds: number) => WalkerState;
  readonly pressed: () => Vec3;
}

export function createPressing(): Pressing {
  let asked = UNPRESSED;
  let pressed = UNPRESSED;
  return {
    press: (push) => (asked = push),
    hold: (walker, ground, seconds) => {
      const aside = easedAside(walker, asked, ground, seconds);
      const moved = sub(aside.position, walker.position);
      asked = sub(asked, moved);
      pressed = add(pressed, moved);
      return aside;
    },
    pressed: () => pressed,
  };
}
