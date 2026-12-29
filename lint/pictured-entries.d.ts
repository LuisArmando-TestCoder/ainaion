import type { Rule } from 'eslint';

export const picturedEntries: Rule.RuleModule;
export function entriesWithoutPicture(page: string, groups: ReadonlyMap<string, ReadonlySet<string>>): readonly string[];
