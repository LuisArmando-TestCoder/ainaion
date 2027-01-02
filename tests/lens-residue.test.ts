/** @central Holds what O asked of a lens that gets dirty: it gathers little by little and never snaps, has a limit, clears by itself, costs nothing when clean, and takes what the wings are made of only where the camera is in them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LENS_RESIDUE_WGSL } from '../src/engine/gpu/shaders/lens-residue.wgsl.ts';
import { createLens, LENS_RESIDUE, type Meeting, type Residue, RESIDUES } from '../src/engine/mappings/lens/index.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import type { Strike } from '../src/engine/physics/thrust.ts';
import { wingsAtLens } from '../src/engine/physics/wings-at-lens.ts';
import { PLACELESS } from '../src/engine/mappings/places/index.ts';
import type { MatterName } from '../src/engine/world/grounds.ts';

const STEP = 1 / 60;
const met = (of: Residue, amount = 1): readonly Meeting[] => [{ of, amount, colour: [0.5, 0.4, 0.3] }];
const shares = (lens: ReturnType<typeof createLens>, of: Residue): number => lens.shown(0)?.share[of] ?? 0;
const ran = (lens: ReturnType<typeof createLens>, of: Residue, seconds: number, meetings: readonly Meeting[]): number[] => Array.from({ length: Math.round(seconds / STEP) }, () => {
  lens.step(meetings, STEP);
  return shares(lens, of);
});

test('every residue gathers without a snap, stays under its limit, and clears by itself until the lens is clean', () => {
  for (const of of RESIDUES) {
    const lens = createLens();
    const all = [0, ...ran(lens, of, 20, met(of)), ...ran(lens, of, 150, [])];
    assert.ok(Math.max(...all) <= LENS_RESIDUE.kinds[of].most && Math.max(...all) > 0.5, of);
    all.slice(1).forEach((share, index) => assert.ok(Math.abs(share - all[index]!) < 0.03, `${of} snaps`));
    assert.equal(lens.shown(0), undefined);
  }
});

test('water washes the lens, and a rewind gives back the lens of that moment', () => {
  const [dry, washed] = [createLens(), createLens()];
  [dry, washed].forEach((lens) => ran(lens, 'dust', 6, met('dust')));
  const before = shares(washed, 'dust');
  const restore = washed.keep();
  ran(dry, 'dust', 2, []);
  ran(washed, 'dust', 2, met('water'));
  assert.ok(shares(washed, 'dust') < 0.5 * shares(dry, 'dust'));
  restore();
  assert.equal(shares(washed, 'dust'), before);
});

const strike = (matter: MatterName): Strike => ({
  source: 'board', since: 0, from: [0, 1000, 0], at: [0, 1000, 0], normal: [0, 1, 0], pull: 9.8, along: [0, 0, -1], velocity: [0, 0, 20], force: 1, steer: 0, gap: 0.3, spread: 0.2,
  matter: { [matter]: 1 }, place: PLACELESS, wings: { left: 1, right: 1 }, share: 1, flow: [0, 0, 0], joined: true, number: 1,
} as Strike);
const IN_THE_WING: Vec3 = [-0.9, 1000.9, 2];

test('the lens takes what the wing is made of, and nothing from a wing that it is not in', () => {
  const kinds = (matter: MatterName): readonly Residue[] => wingsAtLens([strike(matter)], 0.3, IN_THE_WING).map(({ of }) => of);
  assert.deepEqual([kinds('water'), kinds('sand'), kinds('grass')], [['water'], ['dust'], ['blades']]);
  assert.deepEqual(kinds('snow'), ['snow', 'frost']);
  assert.deepEqual(wingsAtLens([strike('water')], 0.3, [0, 1006, 0]), []);
  assert.deepEqual(wingsAtLens([strike('water')], 5, IN_THE_WING), []);
});

test('nothing on the lens shines by itself: every cover is lit by the picture behind it', () => {
  const covers = LENS_RESIDUE_WGSL.split('\n').filter((line) => /color = mix\(/.test(line));
  assert.ok(covers.length >= 4 && covers.every((line) => line.includes('light * ')));
});
