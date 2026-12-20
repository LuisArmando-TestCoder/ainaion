import { PLANET } from '../engine/world/terrain-params.ts';
import { dot, normalize, rotateAround, tangentPart, type Vec3 } from '../engine/math/vec3.ts';
import type { WalkerIntent, WalkerState } from '../engine/physics/walker.ts';
import { upOf, rightOf } from '../engine/physics/walker.ts';

export interface Controls {
  readonly forward: number;
  readonly turn: number;
  readonly steering: boolean;
  readonly journeying: boolean;
  readonly orbit: number;
  readonly pitch: number;
  readonly zoom: number;
}

export interface Input {
  readonly read: () => Controls;
  readonly setZoom: (zoom: number) => void;
}

const FORWARD_KEYS = new Set(['KeyW', 'ArrowUp']);
const BACK_KEYS = new Set(['KeyS', 'ArrowDown']);
const LEFT_KEYS = new Set(['KeyA', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['KeyD', 'ArrowRight']);
const MIN_ZOOM = 0.5;
const MAX_ZOOM = PLANET.radius * 0.6;
const GOLDEN_ELEVATION = 0.2;
const DRAG_RADIANS_PER_PIXEL = 0.005;
const PITCH_INPUT_LIMIT = 1.4;

function anyHeld(held: ReadonlySet<string>, keys: ReadonlySet<string>): boolean {
  for (const key of keys) if (held.has(key)) return true;
  return false;
}

export function createInput(target: HTMLElement, initialZoom: number): Input {
  const held = new Set<string>();
  let journeying = true;
  let orbit = 0;
  let pitch = 0;
  let zoom = initialZoom;
  let drag: { x: number; y: number } | undefined;

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space') journeying = !journeying;
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY };
    target.setPointerCapture(event.pointerId);
  });
  target.addEventListener('pointermove', (event) => {
    if (drag === undefined) return;
    orbit += (event.clientX - drag.x) * DRAG_RADIANS_PER_PIXEL;
    pitch = Math.min(PITCH_INPUT_LIMIT, Math.max(-PITCH_INPUT_LIMIT, pitch + (event.clientY - drag.y) * DRAG_RADIANS_PER_PIXEL));
    drag = { x: event.clientX, y: event.clientY };
  });
  target.addEventListener('pointerup', () => (drag = undefined));
  target.addEventListener(
    'wheel',
    (event) => {
      zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * Math.exp(event.deltaY * 0.0015)));
    },
    { passive: true },
  );

  return {
    read: () => {
      const forward = (anyHeld(held, FORWARD_KEYS) ? 1 : 0) - (anyHeld(held, BACK_KEYS) ? 0.6 : 0);
      const turn = (anyHeld(held, RIGHT_KEYS) ? 1 : 0) - (anyHeld(held, LEFT_KEYS) ? 1 : 0);
      return { forward, turn, steering: forward !== 0 || turn !== 0, journeying, orbit, pitch, zoom };
    },
    setZoom: (value) => {
      zoom = value;
    },
  };
}

export function journeyDirection(walker: WalkerState, sun: Vec3): Vec3 {
  const up = upOf(walker);
  const elevation = Math.asin(Math.max(-1, Math.min(1, dot(up, sun))));
  const towardSun = normalize(tangentPart(sun, up));
  const side = elevation < 0 ? 0 : Math.PI / 2 - Math.max(-1.2, Math.min(1.2, (GOLDEN_ELEVATION - elevation) * 3));
  return rotateAround(towardSun, up, side);
}

export function journeyIntent(controls: Controls, walker: WalkerState, sun: Vec3): WalkerIntent {
  if (controls.steering) return { forward: controls.forward, turn: controls.turn };
  if (!controls.journeying) return { forward: 0, turn: 0 };
  if (walker.blocked) return { forward: 1, turn: 1 };
  const desired = journeyDirection(walker, sun);
  const error = Math.atan2(dot(desired, rightOf(walker)), dot(desired, walker.forward));
  return { forward: 1, turn: Math.max(-0.4, Math.min(0.4, error * 1.5)) };
}
