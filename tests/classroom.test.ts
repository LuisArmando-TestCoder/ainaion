/** @central The classroom: the stone obeys the same law as real ones, nothing in the world stands in its way, every question can be answered from the numbers it shows, and the camera never dives into the ground. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CameraPose } from '../src/engine/camera/index.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { circleSeconds, circleSpeed, energyOf, escapeSpeed, flightOf, gravityAt, type StoneFlight, stoneAt } from '../src/engine/physics/index.ts';
import { rockModelsPatiently, rocksFrom, SEA_RADIUS, surfaceRadius, templeOn, templeTopAt, WORLD_SEED, buildPlanet } from '../src/engine/world/index.ts';
import { hurried } from '../src/engine/math/index.ts';
import { routeThrough } from '../src/engine/life/index.ts';
import { freeGroundOn, sitesOn, surveyPatiently } from '../src/app/survey.ts';
import { type Facts, QUESTIONS } from '../src/app/classroom/first-lesson.ts';
import { numberFrom } from '../src/app/classroom/lesson-card.ts';
import { openLessonKeep } from '../src/app/classroom/lesson-keep.ts';
import { landOver, LESSON_PLACE, lessonPlaceOn } from '../src/app/classroom/lesson-place.ts';
import { createStoneCamera, wantsOverview } from '../src/app/classroom/stone-camera.ts';
import { createStoneTraces } from '../src/app/classroom/stone-traces.ts';
import { flownFor, landedOf, placeOf, thrown, THROWING } from '../src/app/classroom/throwing.ts';

const planet = buildPlanet(WORLD_SEED);
const sites = sitesOn(planet);
const models = hurried(rockModelsPatiently(WORLD_SEED));
const survey = hurried(surveyPatiently(planet, sites, models));
const rocks = rocksFrom(planet, models, survey.rocks, freeGroundOn(planet, sites, routeThrough(survey.route)));
const temple = templeOn(planet)!;
const land = landOver((direction) => Math.max(SEA_RADIUS, surfaceRadius(planet, direction), rocks.topAt(direction), templeTopAt(temple, direction)));
const place = lessonPlaceOn(temple, land.topAt);
const { facts } = place;
const BARE = { topAt: () => SEA_RADIUS, highest: SEA_RADIUS + 1 };
const HAND: Vec3 = [0, 470, 0];
const within = (value: number, truth: number, share: number, what: string): void => assert.ok(Math.abs(value / truth - 1) <= share, `${what}: ${value} is not ${truth}`);
const lastOf = ({ places }: StoneFlight): Vec3 => places[places.length - 1]!;

test('a stone keeps its energy and sweeps equal areas, as Kepler found', () => {
  for (const speed of [70, 78, 84]) {
    const flight = flightOf(HAND, [speed, 0, 0], BARE);
    const speedAt = (index: number): Vec3 => scale(sub(flight.places[index + 1]!, flight.places[index - 1]!), 1 / (flight.times[index + 1]! - flight.times[index - 1]!));
    for (let index = 200; index < flight.places.length - 2; index += 397) {
      within(energyOf(flight.places[index]!, speedAt(index)), energyOf(HAND, [speed, 0, 0]), 2e-3, 'energy');
      within(length(cross(flight.places[index]!, speedAt(index))), HAND[1] * speed, 2e-3, 'area');
    }
    const longHalf = HAND[1] / (2 - (speed / circleSpeed(HAND[1])) ** 2);
    assert.equal(flight.end, 'returns');
    within(flight.farthest, 2 * longHalf - HAND[1], 1e-3, 'farthest point');
    within(flight.seconds, circleSeconds(HAND[1]) * (longHalf / HAND[1]) ** 1.5, 1e-3, 'time around');
  }
});

test('a circle closes where it began, and a stone at escape speed is not bound', () => {
  const around = flightOf(HAND, [circleSpeed(470), 0, 0], BARE);
  assert.equal(around.end, 'returns');
  assert.ok(length(sub(lastOf(around), HAND)) < 0.1);
  within(around.seconds, circleSeconds(470), 1e-3, 'time around');
  assert.equal(flightOf(HAND, [escapeSpeed(470) * 1.001, 0, 0], BARE).end, 'leaves');
});

test('a stone thrown straight up comes back after 2v / g', () => {
  const up = flightOf(HAND, [0, 2, 0], BARE);
  assert.equal(up.end, 'returns');
  within(up.seconds, (2 * 2) / gravityAt(470), 2e-3, 'time up and down');
  assert.ok(length(sub(lastOf(up), HAND)) < 1e-2);
});

test('the stone is where it was when time runs back', () => {
  const flight = flightOf(HAND, [30, 0, 0], BARE);
  assert.deepEqual(stoneAt(flight, 0), HAND);
  assert.deepEqual(stoneAt(flight, -5), HAND);
  assert.deepEqual(stoneAt(flight, 1e9), lastOf(flight));
  assert.deepEqual(stoneAt(flight, 1.234), stoneAt(flight, 1.234));
});

test('nothing stands in the way of the circle, and the being stands on the terrace', () => {
  const flight = flightOf(place.hand, scale(place.toward, facts.circleSpeed), land);
  assert.equal(flight.end, 'returns');
  const room = Math.min(...flight.places.map((at) => length(at) - land.topAt(normalize(at))));
  assert.ok(room > 0.4, `only ${room.toFixed(2)} m of room`);
  assert.ok(facts.drop > 5.5 && facts.drop < 8, `the drop is ${facts.drop}`);
  within(length(place.hand) - length(place.feet), LESSON_PLACE.hand, 1e-6, 'the hand');
});

const SHOWN_DIGITS = { two: (value: number): number => Number(value.toFixed(2)), one: (value: number): number => Number(value.toFixed(1)), none: Math.round };
const { one, none, two } = SHOWN_DIGITS;
const flownWith = (id: string, answer: number) => {
  const question = QUESTIONS.find((each) => each.id === id)!;
  assert.ok(question.kind === 'thrown');
  const stone = thrown(place, question.throws(answer, facts), land, 0);
  return { stone, verdict: question.judge(answer, facts, landedOf(stone)) };
};
const verdictOf = (id: string, answer: number) => flownWith(id, answer).verdict;

test('every question is answered by the numbers on its own card', () => {
  const pull = QUESTIONS[0]!;
  assert.ok(pull.kind === 'measured');
  const watch = two(thrown(place, pull.shows, land, 0).flight.seconds);
  const gravity = one((2 * 12) / watch);
  assert.ok(pull.judge(gravity, facts).isRight, `${gravity} was measured`);
  assert.ok(verdictOf('light', one(one(facts.away) / Math.sqrt((2 * one(facts.drop)) / gravity))).isRight);
  assert.ok(verdictOf('circle', one(Math.sqrt(two(facts.gravity) * none(facts.handRadius)))).isRight);
  assert.ok(verdictOf('return', one((2 * Math.PI * none(facts.handRadius)) / one(facts.circleSpeed))).isRight);
  assert.ok(verdictOf('escape', one(Math.sqrt(2 * two(facts.gravity) * none(facts.handRadius)))).isRight);
});

test('the pull measured by the learner is enough for the circle too', () => {
  assert.ok(verdictOf('circle', one(Math.sqrt(one(facts.gravity) * none(facts.handRadius)))).isRight);
});

test('the button of a throw throws before anything is written', () => {
  for (const question of QUESTIONS.filter(({ kind }) => kind === 'thrown')) {
    assert.ok(question.kind === 'thrown');
    const written = numberFrom(String(question.firstTry));
    assert.ok(written !== undefined, question.id);
    const { stone, verdict } = flownWith(question.id, written);
    assert.ok(stone.flight.places.length > 2, question.id);
    assert.equal(verdict.isRight, false, `${question.id} gives its answer away`);
  }
});

test('wrong answers are told apart', () => {
  const said = (id: string, answer: number): string => {
    const { isRight, says } = verdictOf(id, answer);
    assert.equal(isRight, false, `${answer} for ${id}`);
    return says;
  };
  const hit = facts.away / Math.sqrt((2 * facts.drop) / facts.gravity);
  assert.match(said('light', hit * 0.7), /ante/);
  assert.match(said('light', hit * 1.3), /post/);
  assert.match(said('light', facts.circleSpeed), /nunquam ha descendite/);
  assert.match(said('circle', 40), /ha cadite/);
  assert.match(said('circle', facts.escapeSpeed * 1.1), /non retorna/);
  assert.match(said('return', 30), /ha durate/);
  assert.match(said('escape', facts.circleSpeed * 1.1), /se torna/);
  assert.match(said('escape', facts.escapeSpeed * 1.3), /superflue/);
  assert.match(said('escape', 20), /ha cadite/);
  const pull = QUESTIONS[0]!;
  assert.ok(pull.kind === 'measured');
  assert.match(pull.judge(facts.gravity / 2, facts).says, /medietate/);
});

test('an ellipse that comes back counts as a stone that never lands', () => {
  const { isRight, says } = verdictOf('circle', facts.circleSpeed * 1.1);
  assert.ok(isRight);
  assert.match(says, /ellipse/);
});

test('no throw keeps the learner waiting, and none freezes the picture', () => {
  for (let share = 0.05; share < 3; share += 0.05) {
    const from = process.cpuUsage().user;
    const { stone } = flownWith('escape', facts.escapeSpeed * share);
    assert.ok(stone.flight.seconds / stone.pace <= THROWING.longest + 1e-6);
    assert.ok((process.cpuUsage().user - from) / 1000 < 400, `${share} of escape speed took ${(process.cpuUsage().user - from) / 1000} ms`);
  }
});

test('the view keeps out of the ground, never looks straight down, and is back before the stone', () => {
  const eye = add(place.feet, add(scale(place.toward, -4), scale(place.up, 2.5)));
  const pose: CameraPose = { eye, target: add(place.feet, scale(place.up, 1.4)), up: place.up, fieldOfView: 0.9 };
  for (const [speed, sun] of [[facts.circleSpeed, 1], [facts.circleSpeed * 1.2, -1], [facts.escapeSpeed * 1.02, 1], [45, -1]] as const) {
    const camera = createStoneCamera();
    const stone = thrown(place, { speed, isUpright: false }, land, 0);
    const side = scale(normalize(cross(place.hand, place.toward)), sun);
    const lasts = stone.flight.seconds / stone.pace;
    let [least, before, highest] = [Infinity, pose, 0];
    for (let now = 0; now < lasts + 9; now += 1 / 30) {
      const shown = camera.look(pose, stone, side, 0.6, now, 1 / 30);
      least = Math.min(least, length(shown.eye) - land.topAt(normalize(shown.eye)));
      const look = normalize(sub(shown.target, shown.eye));
      assert.ok(Math.abs(dot(look, shown.up)) < 0.97, `looks along up at ${now.toFixed(1)} s with ${speed.toFixed(0)} m/s`);
      assert.ok(dot(look, normalize(sub(before.target, before.eye))) > 0.99, `the view jumps at ${now.toFixed(1)} s`);
      if (stone.flight.end === 'returns' && lasts - now < 1) assert.equal(camera.share(), 0);
      highest = Math.max(highest, camera.share());
      before = shown;
    }
    assert.ok(least > 0.5, `the eye comes within ${least.toFixed(2)} m of the ground`);
    assert.equal(highest, wantsOverview(stone, lasts / 2) ? 1 : 0);
    assert.equal(camera.share(), 0);
  }
});

test('a lesson draws the stone, what is behind it and the throws before, and nothing ahead of it', () => {
  const drawing = createStoneTraces();
  const stone = thrown(place, { speed: facts.circleSpeed, isUpright: false }, land, 10);
  const early = drawing.shown({ flying: stone, past: [], light: undefined }, 12).count;
  const late = drawing.shown({ flying: stone, past: [], light: undefined }, 40).count;
  assert.ok(early > 1 && late > 5 * early);
  assert.equal(drawing.shown({ flying: stone, past: [], light: undefined }, 9).count, 0);
  const { rows, count } = drawing.shown({ flying: stone, past: [stone.flight], light: place.light }, 20);
  assert.ok(rows.subarray(0, count * 12).every(Number.isFinite));
  assert.equal(flownFor(stone, 12), 2);
  assert.ok(length(sub(placeOf(stone, 10), place.hand)) < 1e-9);
});

test('numbers are read with a point or a comma, and nothing else passes for one', () => {
  assert.equal(numberFrom(' 7,85 '), 7.85);
  assert.equal(numberFrom('61.1'), 61.1);
  assert.equal(numberFrom('18,5 m/s'), 18.5);
  assert.equal(numberFrom('7.85m/s²'), 7.85);
  for (const written of ['', '  ', 'fast', '-3', '0', '1e999', '1.2.3', 'm/s']) assert.equal(numberFrom(written), undefined);
});

test('what was answered is kept, and a browser that refuses does no harm', () => {
  const kept = new Map<string, string>();
  const store = { getItem: (name: string) => kept.get(name) ?? null, setItem: (name: string, value: string) => void kept.set(name, value) } as unknown as Storage;
  openLessonKeep(() => store).write(['pull']);
  assert.deepEqual(openLessonKeep(() => store).read(), ['pull']);
  const refused = openLessonKeep(() => { throw new Error('refused'); });
  refused.write(['pull']);
  assert.deepEqual(refused.read(), []);
});

test('the page has a step for every question', () => {
  const page = readFileSync('src/app/index.html', 'utf8');
  assert.equal([...page.matchAll(/data-step="/g)].length, QUESTIONS.length);
  const words = QUESTIONS.map((question) => question.asks(facts satisfies Facts) + question.idea).join(' ');
  assert.doesNotMatch(words, /NaN|undefined|Infinity/);
});
