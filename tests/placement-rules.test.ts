import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { type BiomeRules, type Candidate, collisionsIn, FIRST_PLANET, type Placed, problemsOf, RIFT_FRAME, sowBiome, sowBiomePatiently, sowingOrder, volunaAt } from '../src/engine/world/index.ts';
import { STRANGE, STRANGE_BIOMES } from './support/strange-planet.ts';

const GROVE: BiomeRules = STRANGE_BIOMES.grove;
const WANTED: Readonly<Record<string, number>> = { spire: 120, boulder: 200, vine: 4000, flower: 3000 };
const GOOD = { slope: 0, wet: 0, light: 1 };

function candidates(seed: number): (kind: string) => readonly Candidate[] {
  const dice = createRng(seed);
  return (kind) => Array.from({ length: WANTED[kind]! }, () => ({ spot: [dice() * 80, 0, dice() * 80], ground: { slope: dice() * 0.6, wet: dice() * 0.8, light: dice() }, size: 0.7 + 0.6 * dice() }));
}

test('nothing in a sown biome collides, stands on wrong ground or loses its host', () => {
  for (const seed of [1, 7, 2024]) {
    const placed = sowBiome(GROVE, candidates(seed));
    assert.deepEqual(collisionsIn(GROVE, placed), []);
    const patient = sowBiomePatiently(GROVE, candidates(seed));
    let [step, pauses] = [patient.next(), 0];
    for (; !step.done; step = patient.next()) pauses += 1;
    assert.ok(pauses > 20);
    assert.deepEqual(step.value, placed);
    for (const kind of Object.keys(GROVE.elements)) assert.ok(placed.some((each) => each.kind === kind), `${kind} grows somewhere`);
  }
});

test('guests come after their hosts and the largest come first', () => {
  assert.deepEqual(sowingOrder(GROVE.elements), ['spire', 'boulder', 'vine', 'flower']);
  const smallHost: BiomeRules['elements'] = { ivy: { ...GROVE.elements.spire!, needs: { kind: 'post', within: 20 } }, post: GROVE.elements.flower! };
  assert.deepEqual(sowingOrder(smallHost), ['post', 'ivy']);
});

test('what other hands placed is caught when it collides', () => {
  const at = (kind: string, x: number, ground = GOOD): Placed => ({ kind, spot: [x, 0, 0], ground, size: 1 });
  assert.match(collisionsIn(GROVE, [at('spire', 0), at('flower', 0.5)])[0]!, /flower collides with spire/);
  assert.match(collisionsIn(GROVE, [at('spire', 0), at('spire', 11)])[0]!, /spire collides with spire/);
  assert.match(collisionsIn(GROVE, [at('vine', 0)])[0]!, /without its spire/);
  assert.match(collisionsIn(GROVE, [at('flower', 0, { ...GOOD, wet: 1 })])[0]!, /does not suit/);
  assert.deepEqual(collisionsIn(GROVE, [at('spire', 0), at('vine', 0.8), at('spire', 12.1), at('flower', 3)]), []);
});

test('rules that contradict each other are named', () => {
  const { spire, flower } = GROVE.elements;
  const wrong: Readonly<Record<string, BiomeRules>> = {
    a: { borders: ['b', 'c'], elements: { spire: { ...spire!, touches: ['flower'], keepsFrom: { flower: 1 } }, flower: flower! } },
    b: { borders: [], elements: { one: { ...flower!, needs: { kind: 'two', within: 3 } }, two: { ...flower!, needs: { kind: 'one', within: 0.1 } }, three: { ...flower!, touches: ['moss'] } } },
  };
  const said = problemsOf(wrong).join('\n');
  for (const expected of [/b does not border a/, /c, which is no biome/, /may touch flower and must keep/, /one needs itself/, /closer than it may come/, /names moss/]) assert.match(said, expected);
});

test('the rules of every planet agree with themselves', () => {
  for (const { biomes = {} } of [FIRST_PLANET, STRANGE, volunaAt(RIFT_FRAME)]) assert.deepEqual(problemsOf(biomes), []);
});
