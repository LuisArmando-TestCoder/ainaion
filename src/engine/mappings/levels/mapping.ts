/** @central What a mapping is: one thing that can be placed, from a cup up to a universe. It is told by its `id`, which is its own alone, by the `types` it shares with others that are used the same way, and by its size. Its `accepts` are the patches where something may come, and only there is a child ever named: a mapping knows what it takes and never who takes it, so it can be put into any other without a copy. A patch with `fills` is filled when the mapping is composed, and one without waits for whoever comes by, such as a person for a chair. `keeps` are the patches that stay free, as before a door. `made` is what the thing is made of and belongs to whoever draws it; the levels hand it on and never look inside. Its space has its origin on the floor in the middle of its footing, looks along x and has y up. */
import type { Accepted, Accepting, Patch, Spot } from './accepting.ts';
import type { Filling } from './filling.ts';

export interface Slot extends Accepting {
  readonly fills?: Pick<Filling, 'kinds' | 'strays'>;
}

export interface Mapping<Made = unknown> extends Accepted {
  readonly id: string;
  readonly accepts: readonly Slot[];
  readonly keeps?: readonly Patch[];
  readonly made?: Made;
}

export interface Standing<Made = unknown> {
  readonly mapping: Mapping<Made>;
  readonly at: Spot;
  readonly turn: number;
  readonly seed: number;
}

const footOf = ({ at, tall }: Patch): number => at[1] + tall;

export const spanOf = ({ where, limits }: Accepting): readonly [low: number, high: number] => [footOf(where), footOf(where) + limits.tall];

export const reachesUp = ({ tall, accepts }: Mapping): number => Math.max(tall, ...accepts.filter(({ fills }) => fills).map((slot) => spanOf(slot)[1]));

export const asPlaced = <Made>(mapping: Mapping<Made>): Mapping<Made> => ({ ...mapping, tall: reachesUp(mapping) });
