import type { Rule } from 'eslint';

export interface Technique {
  readonly marks: readonly RegExp[];
  readonly homes: readonly string[];
  readonly awaits?: readonly string[];
}

export const TECHNIQUES: Readonly<Record<string, Technique>>;
export const oneTechnique: Rule.RuleModule;
