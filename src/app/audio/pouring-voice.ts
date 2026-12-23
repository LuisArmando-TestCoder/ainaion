/** @central The sound of a sanctuary leaving the sea: sheets of water breaking on water, a bright hiss over a broad rush, with loose splashes and bubbles in it, and under it the low grind of stone while the walls still move. POURING holds every knob; the graph lives in sound.ts. */
import type { Vec3 } from '../../engine/math/index.ts';
import type { WaterSound } from './water-voice.ts';
import { splash } from './water-voice.ts';

export const POURING = {
  rushHertz: 620,
  rushSharpness: 0.45,
  rushLevel: 0.85,
  hissHertz: 3400,
  hissSharpness: 0.5,
  hissLevel: 0.36,
  grindHertz: 85,
  grindLevel: 0.75,
  fullMetres: 14,
  splashesPerSecond: 16,
  splashDepth: 0.5,
  followSeconds: 0.35,
} as const;

export interface Pouring {
  readonly at: Vec3;
  readonly flow: number;
  readonly isMoving: boolean;
}

export interface PouringLevels {
  readonly rush: number;
  readonly hiss: number;
  readonly grind: number;
}

export function pouringLevels(pouring: Pouring | null): PouringLevels {
  if (!pouring) return { rush: 0, hiss: 0, grind: 0 };
  return { rush: POURING.rushLevel * pouring.flow, hiss: POURING.hissLevel * pouring.flow ** 1.5, grind: pouring.isMoving ? POURING.grindLevel * pouring.flow : 0 };
}

export function pouringSplash(pouring: Pouring | null, seconds: number, random: () => number): Pick<WaterSound, 'bubbles' | 'slap'> | null {
  if (!pouring || random() > POURING.splashesPerSecond * pouring.flow * seconds) return null;
  return splash(0.3 + 0.7 * random() * pouring.flow, POURING.splashDepth, random);
}
