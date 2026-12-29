/** @central What the being can do once every memory is back. Whoever has gathered every page and then reached the tree of light has one key left, R, and with it the Wendigo becomes human, at once. This says when that key works, passes it on, and tells the camera and the music when the human bursts out. What the human then thinks and does is not decided here. */
import { METAMORPHOSIS, type Monster, mayTurnInto } from '../engine/life/index.ts';
import { distanceBetween } from '../engine/math/index.ts';
import type { Simulation } from '../engine/physics/index.ts';
import type { EndingPhase } from './ending.ts';

export const REMEMBERING = { within: 30, quake: 0.5, quakeFades: 0.8 } as const;

export interface Remembering {
  readonly isComplete: () => boolean;
  readonly mayTurn: () => boolean;
  readonly turn: () => void;
  readonly step: () => void;
  readonly happened: () => readonly 'turned'[];
  readonly quake: () => number;
}

export interface RememberingParts {
  readonly simulation: Pick<Simulation, 'monster' | 'turnMonster' | 'walker'> & { readonly book: Pick<Simulation['book'], 'chapters'> };
  readonly phase: () => EndingPhase;
  readonly memories: readonly string[];
}

const sinceBurst = ({ errand, becomes, spent }: Monster): number | null => (errand === 'turn' && becomes === null ? Math.max(0, spent - METAMORPHOSIS.sinksIn) : null);

export function createRemembering({ simulation, phase, memories }: RememberingParts): Remembering {
  let before: number | null = null;
  let now: number | null = null;
  const isComplete = (): boolean => {
    if (phase() !== 'led') return false;
    const gathered = new Set(simulation.book.chapters());
    return memories.every((memory) => gathered.has(memory));
  };
  const mayTurn = (): boolean => {
    const monster = simulation.monster();
    return mayTurnInto(monster, 'human') && distanceBetween(monster.at, simulation.walker().position) < REMEMBERING.within && isComplete();
  };
  return {
    isComplete,
    mayTurn,
    turn: () => {
      if (mayTurn()) simulation.turnMonster('human');
    },
    step: () => {
      [before, now] = [now, sinceBurst(simulation.monster())];
    },
    happened: () => (before === null && now !== null ? ['turned'] : []),
    quake: () => (now === null ? 0 : REMEMBERING.quake * Math.exp(-now / REMEMBERING.quakeFades)),
  };
}
