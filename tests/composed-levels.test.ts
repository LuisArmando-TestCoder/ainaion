/** @central Holds the levels to their word on things of no particular world: from a cup to a cluster of stars the same rule composes them, a wrong catalogue is refused with its reasons, one part is made the same with or without the rest, and nobody looks where nobody is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Accepting, catalogueOf, composing, type Levels, type Mapping, type Slot, standingAt } from '../src/engine/mappings/levels/index.ts';
import { createRng } from '../src/engine/rng/index.ts';

const dice = (seed: number, salt: number): (() => number) => createRng(seed * 31 + salt);

const thing = (id: string, type: string, half: number, tall: number, accepts: readonly Slot[] = []): Mapping => ({ id, types: [type], footing: { out: [half, half] }, tall, kilograms: 1, accepts });
const taking = (takes: string, half: number, more: Partial<Accepting['limits']> & { readonly only?: string; readonly up?: number; readonly at?: number } = {}): Slot => {
  const { only, up = 0, at = 0, ...limits } = more;
  return { takes, ...(only !== undefined && { only }), how: { does: 'stands' }, where: { at: [at, 0, 0], tall: up, turn: 0, deep: half, half }, limits: { most: 1, tall: 1e12, kilograms: 1e12, apart: 0, ...limits }, fills: { kinds: 'any' } };
};
const LADDER: Levels<unknown> = [
  [thing('cup', 'small', 0.04, 0.1), thing('bowl', 'small', 0.1, 0.1), thing('table', 'table', 0.5, 0.7, [taking('small', 0.45, { most: 3, tall: 0.3, up: 0.7, apart: 0.02 })])],
  [thing('room', 'place', 3, 3, [taking('table', 2.5, { most: 4, tall: 1.5, apart: 0.3 })])],
  [thing('house', 'building', 10, 9, [taking('place', 9, { most: 2, apart: 0.3 })])],
  [thing('town', 'land', 400, 100, [taking('building', 380, { most: 9, apart: 4 })])],
  [thing('planet', 'body', 6e6, 1e7, [taking('land', 5e6, { most: 5, apart: 1e3 })])],
  [thing('cluster', 'stars', 1e12, 1e9, [taking('body', 9e11, { most: 6, apart: 1e9 })])],
];
const ladder = catalogueOf(LADDER);
const composer = composing(ladder, dice);

test('the same rule fills a table, a town and a cluster, and reads from the highest level to the first', () => {
  const all = composer.readDown(standingAt(ladder.named('cluster'), 5), ({ mapping }) => mapping.id !== 'planet');
  assert.equal(all.length, 7);
  const town = composer.readDown(standingAt(ladder.named('town'), 5));
  const levels = town.map(({ mapping }) => ladder.levelOf(mapping.id));
  assert.deepEqual(levels, levels.toSorted((one, other) => other - one));
  assert.equal(levels.at(-1), 0);
  assert.deepEqual(composer.emptyIn(standingAt(ladder.named('town'), 5)), []);
});

test('one part of a world is the same whether or not the rest is ever made, and another seed gives another', () => {
  const town = standingAt(ladder.named('town'), 9);
  const [, second] = composer.childrenOf(town);
  const alone = composer.childrenOf(second!);
  composer.readDown(town);
  assert.deepEqual(composer.childrenOf(composer.childrenOf(town)[1]!), alone);
  assert.notDeepEqual(composer.childrenOf({ ...second!, seed: second!.seed + 1 }), alone);
});

test('nothing beneath what is not seen is made', () => {
  let asked = 0;
  const counted = composing({ ...ladder, offersFor: (...wanted) => { asked++; return ladder.offersFor(...wanted); } }, dice);
  counted.readDown(standingAt(ladder.named('planet'), 3), ({ mapping }) => mapping.id === 'planet');
  assert.equal(asked, 1);
});

test('a type takes whatever is of it, and an id only the one', () => {
  const pair = (only?: string): readonly string[] => {
    const shelf = thing('shelf', 'shelf', 1, 1, [taking('small', 1, { most: 12, apart: 0.01, ...(only !== undefined && { only }) })]);
    const own = catalogueOf([[...LADDER[0]!, shelf]]);
    return [...new Set(composing(own, dice).childrenOf(standingAt(shelf, 2)).map(({ mapping }) => mapping.id))].sort();
  };
  assert.deepEqual(pair(), ['bowl', 'cup']);
  assert.deepEqual(pair('cup'), ['cup']);
});

test('what stands at one height keeps clear, what hangs above it does not mind, and what must stay free does', () => {
  const lamp = { ...taking('lamp', 1, { up: 2, tall: 0.5 }), fills: { strays: 0 } };
  const chest = { ...taking('chest', 1, { tall: 1 }), fills: { strays: 0 } };
  const parts = [thing('lamp', 'lamp', 0.2, 0.4), thing('chest', 'chest', 0.6, 0.8)];
  const held = (room: Mapping): readonly string[] => composing(catalogueOf([[...parts], [room]]), dice).childrenOf(standingAt(room, 1)).map(({ mapping }) => mapping.id);
  assert.deepEqual(held(thing('hall', 'room', 1, 3, [chest, lamp])), ['chest', 'lamp']);
  assert.deepEqual(held(thing('hall', 'room', 1, 3, [chest, { ...chest }])), ['chest']);
  assert.deepEqual(held({ ...thing('hall', 'room', 1, 3, [chest, lamp]), keeps: [{ at: [0, 0, 0], tall: 1.9, turn: 0, deep: 0.5, half: 0.5 }] }), ['lamp']);
});

test('levels that could never be composed are refused, every reason at once', () => {
  const wrong: Levels<unknown> = [
    [thing('box', 'box', 1, 1, [taking('box', 1)]), thing('twin', 'twin', 1, 1), thing('twin', 'twin', 1, 1), thing('cart', 'cart', 1, 1, [taking('wagon', 1)])],
    [thing('wagon', 'wagon', 1, 1), thing('tray', 'tray', 1, 1, [taking('nobody', 1), taking('twin', 0.5), taking('twin', 1, { at: 1 })])],
  ];
  const told = (() => { try { catalogueOf(wrong); return ''; } catch (error) { return (error as Error).message; } })();
  for (const reason of ['2 mappings are called twin', 'cart on level 0 takes wagon from level 1 above it', 'box holds box, and so itself', 'tray takes a nobody, and there is none', 'twin is too wide', 'outside its own footing']) assert.ok(told.includes(reason), `${reason} is missing from\n${told}`);
});
