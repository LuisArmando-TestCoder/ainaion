export interface GameGroup {
  readonly names: readonly string[];
  readonly tables?: readonly string[];
  readonly files: readonly string[];
}

export const GAME_IN_ENGINE: Readonly<Record<string, GameGroup>>;
export const KNOWS_THE_GAME: Readonly<Record<string, readonly string[]>>;
