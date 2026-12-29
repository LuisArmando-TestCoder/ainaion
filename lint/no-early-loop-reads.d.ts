import type { Rule } from 'eslint';

export const importsIn: (text: string) => readonly string[];
export const leadsBack: (from: string, to: string, importsOf: (file: string) => readonly string[]) => boolean;
export const noEarlyLoopReads: Rule.RuleModule;
