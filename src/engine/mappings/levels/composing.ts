/** @central Composes a mapping out of the levels. `childrenOf` fills the patches of one standing thing and of nothing beneath it, and its answer follows from that thing and its seed alone, so any part of a world can be made when somebody looks at it, forgotten, and made again the same. Each child stands in the space of its parent. Patches are filled in the order the parent names them, and each thing keeps clear of what already stands beside it at the same height and of what the parent keeps free. A patch whose things are to be `each another` also looks at what its parent took of that type already, and repeats nothing while there is a choice. Since every patch lies within the footing of its owner, things that do not meet hold nothing that meets. What is thinner than `flat`, such as a rug, hinders nobody. `readDown` goes through the levels from the highest number to the first, tells everything in the space of the thing it began with, and goes only into what `isSeen` lets it. `emptyIn` names every patch that was to be filled and stayed empty, so that nothing is left out in silence. The dice come from outside. */
import { movedPatch, type Patch } from './accepting.ts';
import type { Catalogue } from './catalogue.ts';
import { filled } from './filling.ts';
import { asPlaced, type Mapping, reachesUp, type Slot, spanOf, type Standing } from './mapping.ts';
import type { Taken } from './snapping.ts';

export const COMPOSING = { flat: 0.02, seeds: 2 ** 24 } as const;

export type SeededDice = (seed: number, salt: number) => () => number;

export interface Composer<Made = unknown> {
  readonly childrenOf: (standing: Standing<Made>) => readonly Standing<Made>[];
  readonly readDown: (top: Standing<Made>, isSeen?: (standing: Standing<Made>) => boolean) => readonly Standing<Made>[];
  readonly emptyIn: (top: Standing<Made>) => readonly string[];
}

interface Filled extends Taken {
  readonly id?: string;
  readonly span: readonly [low: number, high: number];
}

const isBeside = ([low, high]: Filled['span'], [from, to]: Filled['span']): boolean => Math.min(high, to) - Math.max(low, from) > COMPOSING.flat;
const keptFree = ({ at, tall, turn, deep, half, isRound = false }: Patch): Filled => ({ at, turn, footing: { out: [deep, half], isRound }, span: [at[1], at[1] + tall] });

function unlike<Made>({ fills }: Slot, offers: readonly Mapping<Made>[], stands: readonly Filled[]): readonly Mapping<Made>[] {
  if (fills?.kinds !== 'each another') return offers;
  const others = offers.filter(({ id }) => stands.every((stand) => stand.id !== id));
  return others.length > 0 ? others : offers;
}

export const standingAt = <Made>(mapping: Mapping<Made>, seed: number): Standing<Made> => ({ mapping, seed, at: [0, 0, 0], turn: 0 });

export function within<Made>(parent: Standing<Made>, child: Standing<Made>): Standing<Made> {
  const { at, turn } = movedPatch({ at: child.at, turn: child.turn, tall: 0, half: 0, deep: 0 }, parent.at, parent.turn);
  return { ...child, at, turn };
}

export function composing<Made>({ named, levelOf, offersFor }: Catalogue<Made>, diceOf: SeededDice): Composer<Made> {
  const filledSlot = (slot: Slot, { mapping, seed }: Standing<Made>, nth: number, stands: readonly Filled[]): readonly Standing<Made>[] => {
    if (!slot.fills) return [];
    const dice = diceOf(seed, nth);
    const offers = unlike(slot, offersFor(slot, levelOf(mapping.id)), stands).map(asPlaced);
    const beside = stands.filter(({ span }) => isBeside(span, spanOf(slot)));
    return filled(slot, offers, { ...slot.fills, dice, beside }).map(({ thing, at, turn }) => ({ mapping: named(thing.id), at, turn, seed: Math.floor(dice() * COMPOSING.seeds) }));
  };
  const slotsFilled = (standing: Standing<Made>): readonly (readonly Standing<Made>[])[] => {
    const { accepts, keeps = [] } = standing.mapping;
    const stands = keeps.map(keptFree);
    return accepts.map((slot, nth) => {
      const children = filledSlot(slot, standing, nth, stands);
      stands.push(...children.map(({ mapping, at, turn }): Filled => ({ id: mapping.id, at, turn, footing: mapping.footing, span: [at[1], at[1] + reachesUp(mapping)] })));
      return children;
    });
  };
  const childrenOf: Composer<Made>['childrenOf'] = (standing) => slotsFilled(standing).flat();
  const readDown: Composer<Made>['readDown'] = (top, isSeen = () => true) => {
    const levels = Array.from({ length: levelOf(top.mapping.id) + 1 }, (): Standing<Made>[] => []);
    levels.at(-1)!.push(top);
    for (const level of levels.toReversed()) for (const standing of level) {
      if (isSeen(standing)) childrenOf(standing).forEach((child) => levels[levelOf(child.mapping.id)]!.push(within(standing, child)));
    }
    return levels.toReversed().flat();
  };
  const emptyIn: Composer<Made>['emptyIn'] = (top) => readDown(top).flatMap((standing) => {
    const children = slotsFilled(standing);
    return standing.mapping.accepts.flatMap(({ fills, takes, only }, nth) => (fills && children[nth]!.length === 0 ? [`${standing.mapping.id} has no ${only ?? takes}`] : []));
  });
  return { childrenOf, readDown, emptyIn };
}
