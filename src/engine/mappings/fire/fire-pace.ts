/** @central How fast fire moves, for every fire and for the light it throws. A fire breathes as the ring of hot gas at its foot swells, lets go and climbs, 1.5/sqrt(D) times a second for a fire D metres across (Cetegen and Ahmed, 1993): the wider the fire, the slower. `paceAcross` turns that into how many of its own heights a flame climbs in a second, as one steady number from the width of the fire when it was lit. A shader may multiply the time by this number alone: whatever changes from picture to picture, a height that breathes or a lean, is multiplied by the whole time played and shakes the flame more the longer one plays. */
import { FIRE_LAYERS, FLAME } from './fire-grammar.ts';

export const FIRE_PACE = { puffs: 1.5, calm: 0.4, waveInCells: 1.7, lightAcross: 0.55, slowerBeat: 0.53 } as const;

export const puffsPerSecond = (across: number): number => FIRE_PACE.puffs / Math.sqrt(across);

export const paceAcross = (across: number): number => (FIRE_PACE.calm * puffsPerSecond(across) * FIRE_PACE.waveInCells) / (FIRE_LAYERS.folds.cells * FIRE_LAYERS.folds.rises * FLAME.stretched);

const beat = 2 * Math.PI * FIRE_PACE.calm * puffsPerSecond(FIRE_PACE.lightAcross);

export const LIGHT_BEATS = { quick: beat, slow: beat * FIRE_PACE.slowerBeat } as const;
