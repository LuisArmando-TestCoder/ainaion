import type { Rule } from 'eslint';

export interface ElementSystem {
  readonly home: readonly string[];
  readonly apart: readonly string[];
  readonly shares?: string;
}

export const DRAWS: RegExp;
export const ELEMENTS: Readonly<Record<string, ElementSystem>>;
export const pieceOf: (filename: string) => string | undefined;
export const elementsOf: (piece: string) => readonly string[];
export const oneElement: Rule.RuleModule;
