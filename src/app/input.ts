import type { WalkerIntent } from '../engine/physics/walker.ts';

export interface Controls {
  readonly forward: number;
  readonly turn: number;
  readonly steering: boolean;
  readonly journeying: boolean;
  readonly orbit: number;
  readonly zoom: number;
}

export interface Input {
  readonly read: () => Controls;
}

const FORWARD_KEYS = new Set(['KeyW', 'ArrowUp']);
const BACK_KEYS = new Set(['KeyS', 'ArrowDown']);
const LEFT_KEYS = new Set(['KeyA', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['KeyD', 'ArrowRight']);

function anyHeld(held: ReadonlySet<string>, keys: ReadonlySet<string>): boolean {
  for (const key of keys) if (held.has(key)) return true;
  return false;
}

export function createInput(target: HTMLElement): Input {
  const held = new Set<string>();
  let journeying = true;
  let orbit = 0;
  let zoom = 1;
  let dragX: number | undefined;

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space') journeying = !journeying;
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointerdown', (event) => {
    dragX = event.clientX;
    target.setPointerCapture(event.pointerId);
  });
  target.addEventListener('pointermove', (event) => {
    if (dragX === undefined) return;
    orbit += (event.clientX - dragX) * 0.005;
    dragX = event.clientX;
  });
  target.addEventListener('pointerup', () => (dragX = undefined));
  target.addEventListener('wheel', (event) => (zoom = Math.min(3, Math.max(0.5, zoom * Math.exp(event.deltaY * 0.001)))), { passive: true });

  return {
    read: () => {
      const forward = (anyHeld(held, FORWARD_KEYS) ? 1 : 0) - (anyHeld(held, BACK_KEYS) ? 0.6 : 0);
      const turn = (anyHeld(held, RIGHT_KEYS) ? 1 : 0) - (anyHeld(held, LEFT_KEYS) ? 1 : 0);
      return { forward, turn, steering: forward !== 0 || turn !== 0, journeying, orbit, zoom };
    },
  };
}

export function journeyIntent(controls: Controls, heading: number, desiredHeading: number): WalkerIntent {
  if (controls.steering) return { forward: controls.forward, turn: controls.turn };
  if (!controls.journeying) return { forward: 0, turn: 0 };
  const difference = Math.atan2(Math.sin(desiredHeading - heading), Math.cos(desiredHeading - heading));
  return { forward: 1, turn: Math.max(-0.4, Math.min(0.4, difference * 1.5)) };
}
