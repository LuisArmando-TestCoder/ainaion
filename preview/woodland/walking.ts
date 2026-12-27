/** @central Walking through the study. One step keeps the eye as high above the ground as the view began, stops at water, trunks and steep banks, and slides along whatever stops it. Keys walk in four directions; the button walks ahead for hands without keys. */
import type { Vec3 } from '../../src/engine/math/vec3.ts';

export interface Grounds {
  readonly heightAt: (x: number, z: number) => number;
  readonly isOpen: (x: number, z: number) => boolean;
}

export interface Walker {
  readonly at: Vec3;
  readonly high: number;
}

export interface Wish {
  readonly ahead: number;
  readonly aside: number;
  readonly isFast: boolean;
}

export const WALK = { metresPerSecond: 2.4, fast: 3, steepest: 1.1, flies: 6, perHeight: 0.3, settles: 5, longestStep: 0.1 } as const;

const KEYS: Readonly<Record<string, readonly [ahead: number, aside: number]>> = {
  KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyA: [0, -1], ArrowLeft: [0, -1], KeyD: [0, 1], ArrowRight: [0, 1],
};

export const walkerAt = (at: Vec3, { heightAt }: Grounds): Walker => ({ at, high: at[1] - heightAt(at[0], at[2]) });

export function stepped({ at, high }: Walker, heading: number, { ahead, aside, isFast }: Wish, elapsed: number, { heightAt, isOpen }: Grounds): Walker {
  const seconds = Math.min(elapsed, WALK.longestStep);
  const pace = (WALK.metresPerSecond * Math.max(1, high * WALK.perHeight) * (isFast ? WALK.fast : 1) * seconds) / Math.max(1, Math.hypot(ahead, aside));
  const [along, across] = [Math.cos(heading), Math.sin(heading)];
  const [dx, dz] = [(along * ahead - across * aside) * pace, (across * ahead + along * aside) * pace];
  const isFlying = high > WALK.flies;
  const canStand = (x: number, z: number): boolean => isFlying || (isOpen(x, z) && heightAt(x, z) - heightAt(at[0], at[2]) <= WALK.steepest * Math.hypot(x - at[0], z - at[2]));
  const ways = [[dx, dz], [dx, 0], [0, dz], [0, 0]] as const;
  const [moveX, moveZ] = (ahead || aside ? ways.find(([x, z]) => canStand(at[0] + x, at[2] + z)) : undefined) ?? [0, 0];
  const [x, z] = [at[0] + moveX, at[2] + moveZ];
  const y = at[1] + (heightAt(x, z) + high - at[1]) * (1 - Math.exp(-WALK.settles * seconds));
  return { at: [x, y, z], high };
}

export function hearWishes(button: HTMLButtonElement): () => Wish {
  const held = new Set<string>();
  const letGo = (): void => held.clear();
  addEventListener('keydown', ({ code, target }) => {
    if (code in KEYS || code.startsWith('Shift')) held.add(code);
    if ((code === 'Enter' || code === 'Space') && target === button) held.add('button');
  });
  addEventListener('keyup', ({ code }) => {
    held.delete(code);
    if (code === 'Enter' || code === 'Space') held.delete('button');
  });
  addEventListener('blur', letGo);
  button.addEventListener('pointerdown', ({ pointerId }) => {
    button.setPointerCapture(pointerId);
    held.add('button');
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => button.addEventListener(name, () => held.delete('button')));
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  return () => {
    const ways = [...held].map((code) => (code === 'button' ? ([1, 0] as const) : KEYS[code] ?? ([0, 0] as const)));
    const summed = (axis: 0 | 1): number => Math.sign(ways.reduce((sum, way) => sum + way[axis], 0));
    return { ahead: summed(0), aside: summed(1), isFast: held.has('ShiftLeft') || held.has('ShiftRight') };
  };
}
