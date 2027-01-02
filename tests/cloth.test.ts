/** @central The cloth of every garment, tried on a plain poncho over both measured bodies: it hangs without letting the body through at every level of detail, holds on through a somersault, and a step never changes the state it starts from. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODIES, type BodyName, type BodyPose, buildOf, createSkinning, fleshOf, wornFrame } from '../src/engine/body/index.ts';
import { CARRIED, CLOTH_HOLDS, CLOTH_MATTERS, type Cloth, type ClothCut, type ClothState, type ClothSurroundings, createCloth, levelFor, type Limb, sharedPixels } from '../src/engine/mappings/cloth/index.ts';
import { foundIn, rotateByQuaternion, turnAbout, type Vec3 } from '../src/engine/math/index.ts';
import { add, dot, mix, sub } from '../src/engine/math/vec3.ts';

const STEP = 1 / 60;
const PULL = 9.81;
const HALF = 0.7;
const LONG = 1.5;
const OVER = 0.19;
const LET_IN = 0.002;
const PIXEL_AT = [0.001, 0.02, 0.05, 0.5] as const;
const NAMES = ['female', 'male'] as const;

function laidOver(rest: BodyPose, sign: 1 | -1): (across: number, down: number) => Vec3 {
  const top = rest.neck[1] - rest.pelvis[1] + 0.05;
  return (across, down) => {
    const along = down - LONG / 2;
    const arc = (OVER * Math.PI) / 2;
    const bend = Math.max(-arc, Math.min(arc, along)) / OVER;
    const aside = sign < 0 ? across - HALF : across;
    const hole = 0.095 * Math.sqrt(1 - Math.min(1, ((along + 0.085) / 0.15) ** 2)) * Math.max(0, 1 - Math.abs(aside) / 0.25);
    const x = aside + sign * hole;
    return [x, top - Math.abs(x) * 0.12 - OVER * (1 - Math.cos(bend)) - Math.max(0, Math.abs(along) - arc), rest.neck[2] - rest.pelvis[2] - OVER * Math.sin(bend)];
  };
}

const ponchoFor = (rest: BodyPose): ClothCut => ({
  cell: 0.05,
  pins: [],
  panels: [{ wide: HALF, tall: LONG, laid: laidOver(rest, -1) }, { wide: HALF, tall: LONG, laid: laidOver(rest, 1) }],
  seams: [{ from: { panel: 0, edge: 'right', start: 0 }, to: { panel: 1, edge: 'left', start: 0 }, long: LONG / 2 - 0.25 }, { from: { panel: 0, edge: 'right', start: LONG / 2 + 0.05 }, to: { panel: 1, edge: 'left', start: LONG / 2 + 0.05 }, long: LONG / 2 - 0.05 }],
});

interface Worn {
  readonly cloth: Cloth;
  readonly rest: BodyPose;
  readonly around: (pose: BodyPose, pixel?: number) => ClothSurroundings;
}

function worn(name: BodyName): Worn {
  const { rest } = buildOf(BODIES[name].rest);
  const { boneDualQuaternions } = createSkinning(BODIES[name]);
  const around: Worn['around'] = (pose, pixel = PIXEL_AT[0]) => ({ gravity: [0, -PULL, 0], wind: [0, 0, 0], limbs: fleshOf(name, boneDualQuaternions(pose)), bodies: [], wearer: wornFrame(pose), pins: [], pixel });
  return { cloth: createCloth(ponchoFor(rest), CLOTH_MATTERS.heavyWool, PULL), rest, around };
}

function outsideOf(at: Vec3, { from, to, radiusFrom, radiusTo }: Limb): number {
  const run = sub(to, from);
  const share = Math.max(0, Math.min(1, dot(sub(at, from), run) / Math.max(1e-12, dot(run, run))));
  const off = sub(at, mix(from, to, share));
  return Math.sqrt(dot(off, off)) - radiusFrom - (radiusTo - radiusFrom) * share;
}

function deepestIn(cloth: Cloth, state: ClothState, { limbs, wearer }: ClothSurroundings): number {
  const places = new Float32Array(cloth.mesh.corners * 3);
  cloth.drawn(state, places, new Float32Array(places.length));
  const inFrame = limbs.map((limb) => ({ ...limb, from: foundIn(wearer, limb.from), to: foundIn(wearer, limb.to) }));
  return Math.max(...Array.from({ length: cloth.mesh.corners }, (_, corner) => Math.max(...inFrame.map((limb) => -outsideOf([places[corner * 3]!, places[corner * 3 + 1]!, places[corner * 3 + 2]!], limb)))));
}

const tumbled = (pose: BodyPose, angle: number): BodyPose => {
  const turn = turnAbout([1, 0, 0], angle);
  const about = (place: Vec3): Vec3 => add(pose.pelvis, rotateByQuaternion(turn, sub(place, pose.pelvis)));
  return Object.fromEntries(Object.entries(pose).map(([joint, place]) => [joint, about(place as Vec3)])) as unknown as BodyPose;
};

for (const name of NAMES) {
  test(`a poncho keeps out of the ${name} body at every level of detail`, () => {
    const { cloth, rest, around } = worn(name);
    PIXEL_AT.forEach((pixel, level) => {
      const surroundings = around(rest, pixel);
      let state = cloth.settled(surroundings, 1.5);
      for (let step = 0; step < 20; step++) state = cloth.step(state, surroundings, STEP);
      assert.equal(state.level, level);
      const deep = deepestIn(cloth, state, surroundings);
      assert.ok(deep < LET_IN, `level ${level}: ${(deep * 1000).toFixed(1)} mm inside`);
    });
  });
}

test('a somersault does not throw a garment off, and no tangle is left of it', () => {
  const { cloth, rest, around } = worn('female');
  let state = cloth.settled(around(rest), 1.5);
  for (let step = 1; step <= 40; step++) state = cloth.step(state, around(tumbled(rest, (step / 40) * 2 * Math.PI)), STEP);
  for (let step = 0; step < 60; step++) state = cloth.step(state, around(rest), STEP);
  assert.equal(state.strays, undefined);
  const neck = foundIn(state.wearer, rest.neck);
  const highest = Math.max(...Array.from({ length: state.at.length / 3 }, (_, point) => foundIn(state.wearer, [state.at[point * 3]!, state.at[point * 3 + 1]!, state.at[point * 3 + 2]!])[1]));
  assert.ok(Math.abs(highest - neck[1]) < 0.12 + CLOTH_HOLDS.slack, 'it still hangs from the shoulders');
});

test('a step leaves the state it starts from as it was, so time can be turned back', () => {
  const { cloth, rest, around } = worn('female');
  const state = cloth.settled(around(rest), 0.2);
  const before = state.at.slice();
  const blown = { ...around(rest), wind: [8, 0, 0] as const };
  const [once, again] = [cloth.step(state, blown, STEP), cloth.step(state, blown, STEP)];
  assert.deepEqual(state.at, before);
  assert.deepEqual(once.at, again.at);
});

test('many cloths share one budget, and the one seen smallest gives way first', () => {
  const work = [100, 20, 4, 0];
  const cloths = [{ cell: 0.05, work, pixel: 0.001 }, { cell: 0.05, work, pixel: 0.004 }, { cell: 0.05, work, pixel: 0.002 }];
  const levels = sharedPixels(cloths, 210).map((pixel) => levelFor(0.05, pixel));
  assert.deepEqual(levels, [0, 2, 0]);
  assert.deepEqual(sharedPixels(cloths, 0).map((pixel) => levelFor(0.05, pixel)), [CARRIED, CARRIED, CARRIED]);
});
