/** @central The sound of a sanctuary leaving the sea: one soft waterfall, a broad rush with a little hiss over it, and nothing else. No drips, no splashes and no stone: while it pours, the drops that fall from his own limbs are silent too. POURING holds every knob; the graph lives in sound.ts. */
import type { Vec3 } from '../../engine/math/index.ts';

export const POURING = {
  rushHertz: 620,
  rushSharpness: 0.45,
  rushLevel: 0.45,
  hissHertz: 3400,
  hissSharpness: 0.5,
  hissLevel: 0.15,
  fullMetres: 14,
  followSeconds: 0.35,
} as const;

export interface Pouring {
  readonly at: Vec3;
  readonly flow: number;
}

export interface PouringLevels {
  readonly rush: number;
  readonly hiss: number;
}

export function pouringLevels(pouring: Pouring | null): PouringLevels {
  if (!pouring) return { rush: 0, hiss: 0 };
  return { rush: POURING.rushLevel * pouring.flow, hiss: POURING.hissLevel * pouring.flow ** 1.5 };
}
