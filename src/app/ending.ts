/** @central The ending. When the being reaches the heart of the tree of light the player's controls stop for good: light swallows everything, the being wakes on the far side of the planet, in the meadow of endless sun at the foot of the great mountain, and from then on it belongs to the Wendigo and walks by itself. Only a new playthrough, or a place picked in the menu, gives the controls back. The phases run in one direction and are counted in simulated seconds. */
import { type Companion, companionOf, keepingOff, type KeptOff, stepCompanion, type Terrain, wayOut } from '../engine/life/index.ts';
import { add, anyPerpendicular, normalize, rotateAround, scale, sub, type Vec3 } from '../engine/math/index.ts';
import { type Simulation, WALK_SPEED, type WalkerIntent } from '../engine/physics/index.ts';
import { isAtHeart } from '../engine/world/index.ts';
import { intentToward } from './steering.ts';

export const ENDING = {
  brightensIn: 2.4,
  whiteFor: 0.5,
  fadesIn: 4.5,
  wakesAfter: 3,
  wayMetres: 85,
  bearings: 10,
  farTilts: [0.4, 0.48, 0.56, 0.64],
  keepsOffTree: 60,
  driestMargin: 1.2,
} as const;

export type EndingPhase = 'free' | 'taken' | 'led';

export interface Ending {
  readonly phase: () => EndingPhase;
  readonly release: () => void;
  readonly light: () => number;
  readonly step: (seconds: number) => void;
  readonly intent: (own: WalkerIntent, seconds: number) => WalkerIntent;
}

export interface EndingParts {
  readonly heart: Vec3;
  readonly simulation: Pick<Simulation, 'walker' | 'monster' | 'befriend'>;
  readonly terrain: Terrain;
  readonly keptOff: readonly KeptOff[];
  readonly wakeAt: (direction: Vec3, facing: Vec3) => void;
}

const STILL_STANDING: WalkerIntent = { forward: 0, turn: 0 };
const eased = (value: number): number => value * value * (3 - 2 * value);

export function farAwayWay(heart: Vec3, terrain: Terrain): readonly Vec3[] {
  const far = scale(normalize(heart), -1);
  let longest: readonly Vec3[] = [];
  for (const tilt of ENDING.farTilts) {
    for (let bearing = 0; bearing < ENDING.bearings; bearing++) {
      const heading = rotateAround(anyPerpendicular(far), far, (2 * Math.PI * bearing) / ENDING.bearings);
      const start = normalize(add(scale(far, Math.cos(tilt)), scale(heading, Math.sin(tilt))));
      if (terrain.under(start).radius < terrain.waterRadius + ENDING.driestMargin) continue;
      const way = wayOut(terrain, start, heading, ENDING.wayMetres);
      if (lengthOf(way) > lengthOf(longest)) longest = way;
      if (lengthOf(longest) >= ENDING.wayMetres) return longest;
    }
  }
  return longest;
}

const lengthOf = (way: readonly Vec3[]): number => (way.length < 2 ? 0 : Math.hypot(...sub(way[way.length - 1]!, way[0]!)));

export function createEnding({ heart, simulation, terrain, keptOff, wakeAt }: EndingParts): Ending {
  const placesKept = [...keptOff, { at: heart, metres: ENDING.keepsOffTree }];
  let phase: EndingPhase = 'free';
  let spent = 0;
  let mind: Companion | null = null;

  const wake = (): void => {
    const way = farAwayWay(heart, terrain);
    const [start, next = heart] = way;
    if (!start) return;
    const friend = way[way.length - 1]!;
    wakeAt(normalize(start), sub(next, start));
    simulation.befriend(friend);
    mind = companionOf(friend, way);
  };

  return {
    phase: () => phase,
    release: () => {
      [phase, spent, mind] = ['free', 0, null];
    },
    light: () => {
      if (phase === 'free') return 0;
      if (phase === 'taken') return eased(Math.min(1, spent / ENDING.brightensIn));
      return 1 - eased(Math.min(1, spent / ENDING.fadesIn));
    },
    step: (seconds) => {
      spent += seconds;
      if (phase === 'free' && isAtHeart(heart, simulation.walker().position)) [phase, spent] = ['taken', 0];
      if (phase !== 'taken' || spent < ENDING.brightensIn + ENDING.whiteFor) return;
      wake();
      [phase, spent] = ['led', 0];
    },
    intent: (own, seconds) => {
      if (phase === 'free') return own;
      if (phase === 'taken' || !mind || spent < ENDING.wakesAfter) return STILL_STANDING;
      const walker = simulation.walker();
      const stepped = stepCompanion(mind, { at: walker.position, friend: simulation.monster(), terrain: keepingOff(terrain, placesKept, walker.position) }, seconds);
      mind = stepped.mind;
      return intentToward(stepped.walk.toward, stepped.walk.metresPerSecond / WALK_SPEED, walker);
    },
  };
}
