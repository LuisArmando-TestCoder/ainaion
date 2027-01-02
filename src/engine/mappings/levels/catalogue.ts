/** @central The flat row of levels. Whoever makes a world hands over one list of mappings for each number, from 0 upward, and nothing in it says what a number means. A mapping takes from its own level or from lower ones, by the type or by the single id, and the catalogue answers which ones those are. It refuses, with every reason at once, whatever could never be composed: two mappings with one id, a patch that nobody fits, a patch that reaches out of the thing it belongs to, a child from a higher level, and a thing that would come to hold itself. */
import { type Accepting, type Patch, refusalOf } from './accepting.ts';
import { asPlaced, type Mapping, type Slot } from './mapping.ts';
import { overPatch, snapped } from './snapping.ts';

export type Levels<Made> = readonly (readonly Mapping<Made>[])[];

export interface Catalogue<Made = unknown> {
  readonly named: (id: string) => Mapping<Made>;
  readonly levelOf: (id: string) => number;
  readonly offersFor: (taking: Pick<Accepting, 'takes' | 'only'>, level: number) => readonly Mapping<Made>[];
}

const SLACK = 1e-6;
const wanted = ({ takes, only }: Slot): string => (only === undefined ? `a ${takes}` : `the ${takes} "${only}"`);

const grouped = <Thing>(things: readonly Thing[], keysOf: (thing: Thing) => readonly string[]): ReadonlyMap<string, readonly Thing[]> => {
  const groups = new Map<string, Thing[]>();
  for (const thing of things) for (const key of keysOf(thing)) groups.set(key, [...(groups.get(key) ?? []), thing]);
  return groups;
};

const isWithin = ({ at: [x, , z], turn, deep, half }: Patch, { footing: { out: [ahead, across] } }: Mapping): boolean => {
  const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  return Math.abs(x) + deep * cos + half * sin <= ahead + SLACK && Math.abs(z) + deep * sin + half * cos <= across + SLACK;
};

function circlesIn<Made>(all: readonly Mapping<Made>[], childrenOf: (mapping: Mapping<Made>) => readonly Mapping<Made>[]): readonly string[] {
  const done = new Set<string>();
  const circles: string[] = [];
  const follow = (mapping: Mapping<Made>, above: readonly string[]): void => {
    const from = above.indexOf(mapping.id);
    if (from >= 0) circles.push(`${[...above.slice(from), mapping.id].join(' holds ')}, and so itself`);
    if (from >= 0 || done.has(mapping.id)) return;
    childrenOf(mapping).forEach((child) => follow(child, [...above, mapping.id]));
    done.add(mapping.id);
  };
  all.forEach((mapping) => follow(mapping, []));
  return circles;
}

export function catalogueOf<Made>(levels: Levels<Made>): Catalogue<Made> {
  const all = levels.flat();
  const byId = new Map(all.map((mapping) => [mapping.id, mapping]));
  const byType = grouped(all, ({ types }) => types);
  const numbers = new Map(levels.flatMap((level, number) => level.map(({ id }) => [id, number] as const)));
  const levelOf = (id: string): number => {
    const level = numbers.get(id);
    if (level === undefined) throw new Error(`No level holds ${id}`);
    return level;
  };
  const named = (id: string): Mapping<Made> => {
    const mapping = byId.get(id);
    if (!mapping) throw new Error(`No level holds ${id}`);
    return mapping;
  };
  const known = new Map<string, readonly Mapping<Made>[]>();
  const offersFor: Catalogue<Made>['offersFor'] = ({ takes, only }, level) => {
    const key = JSON.stringify([takes, only, level]);
    const offers = known.get(key) ?? (byType.get(takes) ?? []).filter(({ id }) => (only === undefined || id === only) && levelOf(id) <= level);
    known.set(key, offers);
    return offers;
  };
  const misfit = ({ id }: Mapping<Made>, slot: Slot): string | null => {
    const tried = offersFor(slot, levelOf(id)).map((offer) => ({ offer, refusal: refusalOf(slot, asPlaced(offer)) ?? (snapped(slot, offer, overPatch(slot.where, [0, 0]), slot.where.turn) ? null : 'too wide the way it is turned') }));
    if (tried.some(({ refusal }) => refusal === null)) return null;
    return `${id} takes ${wanted(slot)}, and ${tried.length === 0 ? 'there is none' : tried.map(({ offer, refusal }) => `${offer.id} is ${refusal}`).join(', ')}`;
  };
  const filledSlots = ({ accepts }: Mapping<Made>): readonly Slot[] => accepts.filter(({ fills }) => fills);
  const troubles = [
    ...[...grouped(all, ({ id }) => [id])].filter(([, same]) => same.length > 1).map(([id, same]) => `${same.length} mappings are called ${id}`),
    ...all.flatMap((mapping) => filledSlots(mapping).flatMap((slot) => [
      ...(byType.get(slot.takes) ?? []).filter(({ id }) => (slot.only === undefined || slot.only === id) && levelOf(id) > levelOf(mapping.id)).map(({ id }) => `${mapping.id} on level ${levelOf(mapping.id)} takes ${id} from level ${levelOf(id)} above it`),
      ...[misfit(mapping, slot)].filter((trouble) => trouble !== null),
      ...(isWithin(slot.where, mapping) ? [] : [`${mapping.id} takes ${wanted(slot)} outside its own footing`]),
    ])),
    ...circlesIn(all, (mapping) => [...new Set(filledSlots(mapping).flatMap((slot) => offersFor(slot, levelOf(mapping.id))))]),
  ];
  if (troubles.length > 0) throw new Error(`These levels cannot be composed:\n${troubles.join('\n')}`);
  return { named, levelOf, offersFor };
}
