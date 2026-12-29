/** @central How finely the skin of the roots is drawn: over how many metres each level of patches settles, and how deep the relief of cave-ground may push it. */
import { type FineSkinLook, fineSkinWgsl } from '../../techniques/index.ts';

export const FINE_SKIN = { levels: [{ pieces: 8, settles: [5, 9] }, { pieces: 4, settles: [17, 25] }, { pieces: 2, settles: [42, 56] }], relief: [16, 25], rounds: 0.65, spacing: [0.22, 0.44] } as const satisfies FineSkinLook;
export const SKIN_GIVES = 1.2;

export const FINE_SKIN_WGSL = fineSkinWgsl(FINE_SKIN, { eye: 'roots.eye.xyz', relief: 'broadRelief', group: 1 });
