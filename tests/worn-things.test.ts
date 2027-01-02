/** @central The book, the staff glider and the hoverboard stand where the body that is drawn carries them: at every speed, through every jump in time and through a doorway, and so does the shade they cast. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { onItsCarrier } from '../lint/on-its-carrier.js';
import { createWornBody } from '../src/app/worn-body.ts';
import { createInBetween } from '../src/app/in-between.ts';
import { carriedThings, notedThings, thingsBetween, thingsNow, type ThingsNoted, type ThingsShown } from '../src/app/worn-things.ts';
import { add, distanceBetween, length, mix, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createGliding } from '../src/engine/physics/gliding.ts';
import { NO_RIDER_ASK } from '../src/engine/physics/hover-ride.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { BOARD_ROW, CHAPTER_SIGNS, GLIDER_ROW, HELD_BOOK_ROW, type Passage } from '../src/engine/world/index.ts';
import { passageThrough, portalOn } from '../src/engine/world/portal.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const AT = { book: HELD_BOOK_ROW.at, staff: GLIDER_ROW.at, board: BOARD_ROW.at } as const;
const THINGS = Object.keys(AT) as (keyof typeof AT)[];
const WAYS = { walking: false, riding: true } as const;
const placeOf = ({ rows }: ThingsShown, thing: keyof typeof AT): Vec3 => [...rows[thing].subarray(AT[thing], AT[thing] + 3)] as unknown as Vec3;
const fromTheBody = (noted: ThingsNoted, thing: keyof typeof AT): Vec3 => sub(placeOf(thingsNow(noted), thing), noted.pelvis);
const movedBy = (by: Vec3): Passage => ({ point: (at) => add(at, by), direction: (way) => way });
const worn = createWornBody();
const notedOf = (simulation: Simulation): ThingsNoted => notedThings(simulation, worn, simulation.body().pelvis);

function carrier(isRiding: boolean): { readonly simulation: Simulation; readonly go: () => void } {
  const gliding = createGliding(null);
  gliding.give();
  const simulation = createSimulation({ under: () => ({ radius: PLANET.radius }) }, normalize([0, 0, 1]), [0, 1, 0], undefined, undefined, undefined, gliding);
  simulation.boarding.give();
  simulation.book.give({ isBound: true, sheet: 0, chapters: CHAPTER_SIGNS });
  const go = (): void => simulation.step({ forward: isRiding ? 0 : 1, turn: 0, rider: { ...NO_RIDER_ASK, throttle: 1 } }, STEP);
  for (let t = 0; t < 0.5; t += STEP) go();
  if (isRiding) assert.ok(simulation.turnRide());
  return { simulation, go };
}

function staysOn(before: ThingsNoted, after: ThingsNoted, blend: number, where: string): void {
  const shown = thingsBetween(before, after, blend);
  const pelvis = mix(before.pelvis, after.pelvis, blend);
  for (const thing of THINGS) {
    const off = distanceBetween(sub(placeOf(shown, thing), pelvis), mix(fromTheBody(before, thing), fromTheBody(after, thing), blend));
    assert.ok(off < 0.01, `${where} the ${thing} is ${(off * 100).toFixed(0)} cm off`);
  }
  shown.rods.forEach(({ from }) => assert.ok(distanceBetween(from, pelvis) < 1.6, `${where} a shade is left behind`));
}

test('at 150 metres a second everything worn keeps its distance to the body, and its shade with it', () => {
  const dice = createRng(7);
  for (const [way, isRiding] of Object.entries(WAYS)) {
    for (const metresPerSecond of [0, 20, 150]) {
      const { simulation, go } = carrier(isRiding);
      let gone = 0;
      const noted = (): ThingsNoted => carriedThings(notedOf(simulation), movedBy([gone, 0, 0]));
      for (let step = 0; step < 60; step++) {
        const before = noted();
        go();
        gone += metresPerSecond * STEP;
        staysOn(before, noted(), dice(), `${way} at ${metresPerSecond} m/s`);
      }
    }
  }
});

test('when time goes back, by three steps or by a day, everything worn goes with the body', () => {
  for (const isRiding of Object.values(WAYS)) {
    const { simulation, go } = carrier(isRiding);
    for (let step = 0; step < 90; step++) go();
    const restore = simulation.keep();
    const then = notedOf(simulation);
    for (let step = 0; step < 90; step++) go();
    if (!isRiding) simulation.turnStaff();
    for (let step = 0; step < 60; step++) go();
    const now = notedOf(simulation);
    restore();
    const back = notedOf(simulation);
    THINGS.forEach((thing) => assert.ok(distanceBetween(fromTheBody(then, thing), fromTheBody(back, thing)) < 1e-3, `the ${thing} stays behind`));
    for (const blend of [0, 0.3, 0.9]) {
      staysOn(now, back, blend, 'going back');
      staysOn(carriedThings(now, movedBy([9000, 0, 0])), back, blend, 'a day back');
    }
  }
});

test('through a doorway everything worn comes along', () => {
  const near = portalOn([0, 0, PLANET.radius], [0, 10, PLANET.radius]);
  const far = portalOn([PLANET.radius, 0, 0], [PLANET.radius, 7, 7]);
  const before = notedOf(carrier(false).simulation);
  const beyond = carriedThings(before, passageThrough(near, far));
  THINGS.forEach((thing) => assert.ok(Math.abs(length(fromTheBody(beyond, thing)) - length(fromTheBody(before, thing))) < 1e-3));
});

test('what moves by itself keeps its pace when time goes back too', () => {
  const glide = createInBetween(1, { stride: 1, farthestMove: 0.5 });
  glide.mix(Float32Array.of(1.2), 1, 3 * STEP, 1);
  assert.ok(Math.abs(glide.mix(Float32Array.of(0), 1, 0, 0.5)[0]! - 0.6) < 1e-6);
});

test('a picture that asks a carried thing for its place by itself is refused', () => {
  const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'on-its-carrier': onItsCarrier } } }, rules: { 'ainaion/on-its-carrier': 'error' } }] as unknown as Linter.Config[];
  const complaints = (code: string, filename: string): number => new Linter().verify(code, config, { filename }).length;
  for (const code of ['simulation.book.pack(row, 0);', 'const r = gliding.rods();', 'simulation.boarding.pack(row);']) {
    assert.equal(complaints(code, 'src/app/main.ts'), 1, code);
    assert.equal(complaints(code, 'src/app/worn-things.ts'), 0, code);
  }
  assert.equal(complaints('boating.pack(now, rows);', 'src/app/main.ts'), 0);
});
