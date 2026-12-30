/** @central Holds that a baked movement shows what the movement itself would, that each lies in the sheet of its tier, and that a far person stands where the real one stands. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bakedStepsPatiently, PEOPLE_MOTION, peopleMotionOf, targetPose } from '../src/engine/anim/index.ts';
import { type BodyPose, createWardrobe, EASY_HANDS, laidOn, parseFigureMesh } from '../src/engine/body/index.ts';
import { isUnseen, OTHERS } from '../src/app/company.ts';
import { butterflyRuns } from '../src/engine/gpu/butterfly-pass.ts';
import { add, distanceBetween, halfOf, hurried, type Vec3 } from '../src/engine/math/index.ts';
import { ANIMAL_MOTIONS, bakedAnimals, WING_BEATS, wingMotion } from '../src/engine/mesh/index.ts';
import { BUTTERFLIES, BUTTERFLY_FLOATS } from '../src/engine/world/index.ts';

const meshOf = (file: string) => parseFigureMesh(new Uint8Array(readFileSync(`assets/${file}.bin`)));
const wardrobe = createWardrobe();
const people = peopleMotionOf(hurried(bakedStepsPatiently({ female: meshOf('figure-female'), male: meshOf('figure') }, wardrobe)));

const GROUND: Vec3 = [0, 900, 0];
const standing = (speed: number, turn: number): BodyPose => Object.fromEntries(Object.entries(laidOn(wardrobe.male, targetPose(turn, speed), EASY_HANDS, 0)).map(([joint, at]) => [joint, add(at, GROUND)])) as unknown as BodyPose;

test('half floats keep a place to a tenth of a millimetre', () => {
  assert.equal(halfOf(1), 0x3c00);
  assert.equal(halfOf(-2), 0xc000);
  assert.equal(halfOf(0), 0);
  assert.throws(() => halfOf(70_000), RangeError);
});

test('the first corner of a sheet is where the movement has it', () => {
  const { texels } = bakedAnimals('shown');
  const { first, corners } = ANIMAL_MOTIONS.shown.meadowButterfly;
  const { place } = wingMotion(WING_BEATS.meadow).poseAt(0, 0)(2);
  const at = (first + 2 * 2) * 4;
  assert.deepEqual([...texels.subarray(at, at + 3)], place.map(halfOf));
  assert.equal(ANIMAL_MOTIONS.shown.sunwing.first, corners * WING_BEATS.meadow.moments * WING_BEATS.meadow.glide.moods * 2);
});

test('animals that touch the world are tracked, the others are for show', () => {
  assert.deepEqual(Object.keys(ANIMAL_MOTIONS.tracked), ['nightwing', 'bat']);
  assert.deepEqual(Object.keys(ANIMAL_MOTIONS.shown), ['meadowButterfly', 'sunwing', 'caveButterfly']);
  assert.equal(people.sheet.tier, 'players');
});

test('a person at a baked speed is found again, on the same ground', () => {
  for (const speed of PEOPLE_MOTION.speeds) {
    const { at, metresOff } = people.likenessOf('male', standing(speed, 0.37), [0, 0, 1]);
    assert.ok(metresOff < 0.03, `${metresOff} m off at ${speed} m/s`);
    assert.ok(distanceBetween(at, GROUND) < 0.03);
  }
});

test('whoever is near, or moves as no walk does, keeps a real skeleton', () => {
  const walking = people.likenessOf('male', standing(1.6, 0.2), [0, 0, 1]);
  const pose = standing(1.6, 0.2);
  const reaching = people.likenessOf('male', { ...pose, handR: add(pose.handR, [0, 0.8, 0]) }, [0, 0, 1]);
  assert.equal(isUnseen(walking, OTHERS.bakedBeyond - 1), false);
  assert.equal(isUnseen(walking, 100), true);
  assert.equal(isUnseen(reaching, 100), false);
});

test('every butterfly lies in one run, inside the ball of that run', () => {
  const rows = new Float32Array(300 * BUTTERFLY_FLOATS);
  for (let index = 0; index < 300; index++) for (let knot = 0; knot < BUTTERFLIES.knots; knot++) rows.set([index * 2 + knot, 900, 0, 0.5], index * BUTTERFLY_FLOATS + knot * 4);
  const runs = butterflyRuns(rows);
  assert.equal(runs.reduce((sum, { count }) => sum + count, 0), 300);
  runs.forEach(({ first, count, middle, reach }) => {
    for (let index = first; index < first + count; index++) assert.ok(distanceBetween(middle, [index * 2 + BUTTERFLIES.knots - 1, 900, 0]) < reach);
  });
});
