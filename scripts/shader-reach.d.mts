export type Stage = 'vertex' | 'fragment' | 'compute';
export interface Reached {
  readonly name: string;
  readonly group: number;
  readonly binding: number;
  readonly kind: string;
  readonly way: readonly string[];
}
export function bindingsIn(code: string): ReadonlyMap<string, { readonly group: number; readonly binding: number; readonly kind: string }>;
export function functionsReached(text: string, stage: Stage): ReadonlySet<string>;
export function entriesOf(text: string): readonly { readonly entry: string; readonly stage: Stage; readonly reaches: readonly Reached[] }[];
