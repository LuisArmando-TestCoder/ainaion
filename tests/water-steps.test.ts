/** @central Walking through water sounds like water because it follows what is known about it: bubbles ring at the pitch their size gives them and fade as physics says, and the sound follows the drawn legs, with an entry and an exit for every step in the shallows, only stirring once the feet stay under, lower notes in deeper water, and silence when nothing moves. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bubbleDamping, bubbleHertz, bubbleSeconds, renderWater, type Bubble } from '../src/app/audio/bubbles.ts';
import { DRY_LIMB, largestBubble, limbSound, splash, toneAt, WATER_STEPS, type Wetness } from '../src/app/audio/water-voice.ts';
import { limbsInWater } from '../src/engine/physics/limbs-in-water.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { PACES, type Ground } from '../src/engine/physics/walker.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';

const RATE = 48000;
const STEP = 1 / 60;
const SETTLE = 120;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const AIR = { gamma: 1.4, pressure: 101325, density: 998, soundSpeed: 1481, heat: 1.6e6 };

test('a bubble rings at its Minnaert pitch and loses energy by sound and heat, as measured for air in water', () => {
  for (const radius of [0.0005, 0.001, 0.003, 0.01]) {
    const hertz = Math.sqrt((3 * AIR.gamma * AIR.pressure) / AIR.density) / (2 * Math.PI * radius);
    const bySound = Math.sqrt((3 * AIR.gamma * AIR.pressure) / (AIR.density * AIR.soundSpeed ** 2));
    const byHeat = Math.sqrt((9 * (AIR.gamma - 1) ** 2 * hertz) / (4 * AIR.heat));
    assert.ok(Math.abs(bubbleHertz(radius) / hertz - 1) < 0.02, `${radius} m rings at ${bubbleHertz(radius).toFixed(0)}, not ${hertz.toFixed(0)} Hz`);
    assert.ok(Math.abs(bubbleDamping(radius) / (Math.PI * hertz * (bySound + byHeat)) - 1) < 0.25, `${radius} m fades at the wrong rate`);
  }
});

function crossings(samples: Float32Array, from: number, to: number): number {
  let count = 0;
  for (let index = Math.floor(from * RATE) + 1; index < to * RATE; index++) if (samples[index - 1]! < 0 !== samples[index]! < 0) count++;
  return count / 2 / (to - from);
}

test('the drawn sound of one bubble has its pitch, climbs when it rises, and dies away', () => {
  const bubble: Bubble = { delay: 0, radius: 0.005, loudness: 1, rise: 0 };
  const still = renderWater(RATE, [bubble], null, createRng(1));
  assert.ok(Math.abs(crossings(still, 0, 0.05) / bubbleHertz(0.005) - 1) < 0.05);
  const rising = renderWater(RATE, [{ ...bubble, rise: 0.1 }], null, createRng(1));
  assert.ok(crossings(rising, 0.04, 0.08) > crossings(rising, 0, 0.04) * 1.1);
  assert.ok(still.length < (bubbleSeconds(0.005) + 0.001) * RATE && Math.abs(still.at(-1)!) < 0.01);
});

interface Walked {
  readonly entries: number;
  readonly exits: number;
  readonly bubbles: readonly Bubble[];
}

function walked(depth: number, pace: number, seconds = 6): Walked {
  const ground: Ground = { under: () => ({ radius: SEA - depth }), sea: SEA };
  const simulation = createSimulation(ground, [0, 0, 1], [1, 0, 0]);
  const random = createRng(5);
  const wetness = new Map<string, Wetness>();
  const bubbles: Bubble[] = [];
  let entries = 0;
  let exits = 0;
  let before = simulation.body();
  for (let frame = 0; frame < SETTLE + seconds * 60; frame++) {
    simulation.step({ forward: pace, turn: 0 }, STEP);
    const limbs = limbsInWater(before, simulation.body(), STEP, { ground, waterRadius: SEA });
    before = simulation.body();
    if (frame < SETTLE) continue;
    limbs.forEach((limb) => {
      const { sound, wetness: next } = limbSound(limb, wetness.get(limb.limb) ?? DRY_LIMB, STEP, random);
      wetness.set(limb.limb, next);
      bubbles.push(...sound.bubbles);
      if (limb.crossing === 'in') entries++;
      if (limb.crossing === 'out') exits++;
    });
  }
  return { entries, exits, bubbles };
}

const meanRadius = ({ bubbles }: Walked): number => bubbles.reduce((sum, bubble) => sum + bubble.radius, 0) / bubbles.length;

test('in the shallows every step goes in and comes out once; knee deep the feet stay under and only stir', () => {
  const shallow = walked(0.06, PACES.walk);
  assert.ok(shallow.entries >= 8 && shallow.entries <= 14, `${shallow.entries} entries in six seconds`);
  assert.ok(Math.abs(shallow.entries - shallow.exits) <= 1);
  const deep = walked(0.4, PACES.walk);
  assert.equal(deep.entries + deep.exits, 0);
  assert.ok(deep.bubbles.length > 200);
});

test('deeper water sounds lower, quicker legs stir more, and standing still is silent', () => {
  assert.ok(meanRadius(walked(0.4, PACES.walk)) > meanRadius(walked(0.06, PACES.walk)) * 1.3);
  assert.ok(walked(0.06, PACES.sprint).bubbles.length > walked(0.06, PACES.walk).bubbles.length * 1.3);
  assert.ok(walked(0.4, 0).bubbles.length < 5);
  assert.equal(walked(-1, PACES.walk).bubbles.length, 0);
});

test('a harder splash is louder and brighter in its slap, throws more bubbles, and never overloads the ear', () => {
  const [soft, hard] = [splash(0.2, 0.3, createRng(3)), splash(1, 0.3, createRng(3))];
  assert.ok(hard.slap.level > soft.slap.level * 3 && hard.slap.hertz > soft.slap.hertz && hard.bubbles.length > soft.bubbles.length);
  assert.ok(hard.bubbles.every((bubble) => bubble.radius <= largestBubble(0.3)));
  const loudest = renderWater(RATE, hard.bubbles, hard.slap, createRng(3)).reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  assert.ok(loudest * WATER_STEPS.level < 1.2, `a splash peaks at ${(loudest * WATER_STEPS.level).toFixed(2)}`);
});

test('a deep stroke has its bass held back and its middle brought a little forward, and the shallows are left as they are', () => {
  assert.ok(Object.values(toneAt(0)).every((decibels) => Math.abs(decibels) === 0));
  const deep = toneAt(3);
  assert.ok(deep.bassDecibels <= -10 && deep.middleDecibels > 1 && deep.middleDecibels <= 4);
});

test('a splash asked for above the waterline is small, never empty', () => {
  for (const depth of [-2, -0.3, -0.1, 0]) {
    assert.equal(largestBubble(depth), largestBubble(0));
    const { bubbles, slap } = splash(0.5, depth, createRng(5));
    assert.ok(renderWater(RATE, bubbles, slap, createRng(5)).length > 0);
  }
});

test('while a sanctuary pours, a wet limb sheds and drips nothing, and still sounds as it goes in', () => {
  const limb = { limb: 'left', position: [0, 0, 0], waterDepth: 0.5, speed: 2 } as const;
  const leaving = { ...limb, under: 0, crossing: 'out' } as unknown as Parameters<typeof limbSound>[0];
  const entering = { ...limb, under: 0.1, crossing: 'in' } as unknown as Parameters<typeof limbSound>[0];
  const bubblesOf = (moving: typeof leaving, mayDrip: boolean): number => limbSound(moving, DRY_LIMB, 1, () => 0.5, mayDrip).sound.bubbles.length;
  assert.ok(bubblesOf(leaving, true) > 0);
  assert.equal(bubblesOf(leaving, false), 0);
  assert.ok(bubblesOf(entering, false) > 0);
});
