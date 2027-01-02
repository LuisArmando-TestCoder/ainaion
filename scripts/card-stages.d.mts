export interface Shown {
  readonly stages: ReadonlySet<string>;
  readonly kinds: ReadonlySet<string>;
}

export interface PipelineRead {
  readonly at: string;
  readonly isAuto: boolean;
  readonly groups: readonly ReadonlyMap<number, Shown>[];
  readonly lost: readonly string[];
  readonly stages: readonly { readonly stage: string; readonly corners: ReadonlyMap<number, readonly string[]>; readonly unfollowed?: readonly string[]; readonly entries: readonly string[]; readonly producers: readonly string[]; readonly lost: readonly string[] }[];
}

export const judged: (pipelines: readonly PipelineRead[], written: ReadonlyMap<string, readonly ReadonlySet<string>[]>) => { readonly faults: readonly string[]; readonly lost: readonly string[] };
