import type { GameGroup } from '../lint/game-in-engine.js';

interface BorderLists {
  readonly GAME_IN_ENGINE: Readonly<Record<string, GameGroup>>;
  readonly KNOWS_THE_GAME: Readonly<Record<string, readonly string[]>>;
}

export function borderGrown(before: BorderLists, now: BorderLists): readonly string[];
