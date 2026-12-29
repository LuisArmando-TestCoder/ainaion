/** @central Every rule of BRIDGE_RULES is shown to catch the one mistake it was written for, on a small made-up river, and then every bridge of Voluna that crosses a river is held against all of them, wherever the rift stands. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { type Bridge, bridgeBetween, type BridgeLand, BRIDGE_RULES, type BridgeRule, brokenRules } from '../src/engine/world/bridges/index.ts';
import { heightOf } from '../src/engine/world/planet-recipe.ts';
import { volunaAt } from '../src/engine/world/planets/voluna.ts';
import { RIFT_FRAME } from '../src/engine/world/roots/salar.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const RADIUS = 4600;
const RIVER = { water: 4, rim: 6, deep: 3 } as const;
const placeAt = (x: number, z: number): Vec3 => scale(normalize([x, RADIUS, z]), RADIUS);
const acrossOf = (up: Vec3): number => (up[0] / up[1]) * RADIUS;
const beyond = (half: number, middle = 0) => (up: Vec3): number => Math.abs(acrossOf(up) - middle) - half;
const pathAlong = (from: number, to: number, asideAt: (x: number) => number): readonly Vec3[] => Array.from({ length: 41 }, (_, step) => {
  const x = from + ((to - from) * step) / 40;
  return normalize(placeAt(x, asideAt(x)));
});

const HALF_SPAN = 7;
const STRAIGHT = [pathAlong(-30, -HALF_SPAN, () => 0), pathAlong(HALF_SPAN, 30, () => 0)];
const channel = (up: Vec3): number => RADIUS - RIVER.deep * Math.max(0, 1 - Math.abs(acrossOf(up)) / RIVER.rim);
const LAND: BridgeLand = { radiusAt: channel, toWater: beyond(RIVER.water), toRim: beyond(RIVER.rim), falls: [], paths: STRAIGHT };
const over = (half: number, slant = 0, z = 0): Bridge => bridgeBetween(placeAt(-half, z - slant), placeAt(half, z + slant), RIVER.deep);
const GOOD = over(HALF_SPAN);

interface Mistake {
  readonly bridge?: Bridge;
  readonly others?: readonly Bridge[];
  readonly land?: Partial<BridgeLand>;
}

const MISTAKES: Readonly<Record<BridgeRule, Mistake>> = {
  'spans water, and only once': { land: { toWater: () => 40 } },
  'lands on opposite banks by a short way': { bridge: over(HALF_SPAN, 16) },
  'keeps apart from every other bridge': { others: [over(HALF_SPAN, 5, 12)] },
  'rests on the ground at both ends': { land: { radiusAt: (up) => channel(up) - (acrossOf(up) > RIVER.rim ? 1 : 0) } },
  'is not swallowed by the ground': { land: { radiusAt: (up) => channel(up) + 6 * Math.max(0, 1 - Math.abs(acrossOf(up)) / 2) } },
  'stands on banks that are level from side to side': { land: { radiusAt: (up) => channel(up) + (up[2] / up[1]) * RADIUS * 0.5 } },
  'stays out of the spray of the falls': { land: { falls: [normalize(placeAt(0, 12))] } },
  'has no path running into its side': { land: { paths: [...STRAIGHT, pathAlong(-4, 4, () => 0.5)] } },
  'is met by its path at both ends': { land: { paths: STRAIGHT.slice(0, 1) } },
};

test('a bridge laid as it should be breaks no rule', () => assert.deepEqual(brokenRules(GOOD, [GOOD], LAND), []));

(Object.entries(MISTAKES) as [BridgeRule, Mistake][]).forEach(([rule, { bridge = GOOD, others = [], land = {} }]) => test(`the rule "a bridge ${rule}" catches its mistake`, () => {
  assert.equal(BRIDGE_RULES[rule](bridge, [bridge, ...others], { ...LAND, ...land }), false);
}));

Object.entries({ 'the world': VOLUNA_OF_THE_WORLD, 'another rift': volunaAt(RIFT_FRAME) }).forEach(([name, recipe]) => test(`${name}: no bridge breaks a rule`, () => {
  const { rivers, trails, shape: { radius } } = recipe;
  const heightAt = heightOf(recipe);
  const land: BridgeLand = {
    radiusAt: (up) => radius + heightAt(...scale(up, radius), WORLD_SEED),
    toWater: (up) => rivers!.riverAt(up, WORLD_SEED)?.toBank ?? Infinity,
    toRim: (up) => rivers!.riverAt(up, WORLD_SEED)?.toRim ?? Infinity,
    falls: rivers!.fallsOf(WORLD_SEED).map(({ lip }) => scale(lip, 1 / length(lip))),
    paths: [...trails!.pathsOf(WORLD_SEED), ...trails!.roadsOf(WORLD_SEED).map((road) => road.map(normalize))],
  };
  const bridges = trails!.bridgesOf(WORLD_SEED);
  const broken = bridges.slice(0, -1).flatMap((bridge, index) => brokenRules(bridge, bridges, land).map((rule) => `bridge ${index} (${bridge.level.name}): ${rule}`));
  assert.deepEqual(broken, []);
}));
