import type { Rule } from 'eslint';

export type Body = 'rules' | 'steers' | 'gives way' | 'planned' | 'ground' | 'water' | 'air' | 'light' | 'surface' | 'picture';

export interface ElementSystem {
  readonly body: Body;
  readonly sown?: string;
  readonly home: readonly string[];
  readonly apart: readonly string[];
  readonly shares?: readonly string[];
}

export const DRAWS: RegExp;
export const ELEMENTS: Readonly<Record<string, ElementSystem>>;
export const pieceOf: (filename: string) => string | undefined;
export const elementsOf: (piece: string) => readonly string[];
export const oneElement: Rule.RuleModule;
