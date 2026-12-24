/** @central The menu: everything it offers is on the page at once, the world slows and comes back as one motion, and a closed menu costs nothing. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CHEAT_HOURS, CHEAT_PLACES } from '../src/app/cheats.ts';
import { createInBetween } from '../src/app/in-between.ts';
import { createMenuMotion, MENU_MOTION } from '../src/app/menu-motion.ts';
import { SWITCHES } from '../src/app/menu-panel.ts';
import { createWheelTurn, slideAt, SLIDES } from '../src/app/slides.ts';
import { STEP_SECONDS } from '../src/engine/clock/fixed-step.ts';

const page = readFileSync('src/app/index.html', 'utf8');
const look = readFileSync('src/app/look.css', 'utf8');
const FRAME = 1 / 60;

test('the page offers every place, every hour, every switch, resume and restart', () => {
  for (const place of CHEAT_PLACES) assert.ok(page.includes(`data-place="${place}"`), `no way to ${place}`);
  for (const hour of CHEAT_HOURS) assert.ok(page.includes(`data-hour="${hour}"`), `no ${hour}`);
  for (const name of SWITCHES) assert.ok(page.includes(`data-cheat="${name}"`), `no switch for ${name}`);
  for (const act of ['resume', 'restart']) assert.ok(page.includes(`data-act="${act}"`));
});

test('every slide has its name in the row that turns to it, in the same order', () => {
  const slides = [...page.matchAll(/class="slide" aria-label="([^"]+)"/g)].map(([, name]) => name);
  const names = [...page.matchAll(/<button data-slide>([^<]+)</g)].map(([, name]) => name);
  assert.ok(slides.length > 1);
  assert.deepEqual(names, slides);
});

test('one push of the wheel turns one slide, however long it rolls out', () => {
  const turn = createWheelTurn();
  const rolled = Array.from({ length: 30 }, (_, step) => turn(0, 90 - step * 3, step * 16));
  assert.equal(rolled.reduce<number>((sum, by) => sum + by, 0), 1);
  assert.equal(turn(0, -60, 480 + SLIDES.quietMilliseconds), -1);
  assert.equal(turn(80, 5, 2000), 0, 'a sideways swipe belongs to the browser');
});

test('the slide shown is the nearest one, and never one past the ends', () => {
  assert.deepEqual([-40, 0, 349, 351, 9000].map((scrolled) => slideAt(scrolled, 700, 6)), [0, 0, 0, 1, 5]);
});

test('nothing in the menu scrolls down, folds away or sits on a panel', () => {
  assert.doesNotMatch(page + look, /<details|<select|role="tab|overflow(-y)?: (auto|scroll)/);
  const menuRules = (page + look).split('\n').filter((line) => /^\s*(#menu|\.slide|\.spread|\.groups|\.entries|\.keys|\.openers|\.side)/.test(line));
  menuRules.forEach((rule) => assert.doesNotMatch(rule, /background|border(?!-box)|box-shadow/));
});

test('opening slows the world smoothly to its slowest pace, and closing brings it back', () => {
  const motion = createMenuMotion(() => false);
  assert.equal(motion.pace(), 1);
  assert.equal(motion.prism(), undefined);
  let before = 1;
  const run = (seconds: number, isOpen: boolean): void => {
    for (let t = 0; t < seconds; t += FRAME) {
      motion.step(FRAME, isOpen);
      assert.ok(Math.abs(motion.pace() - before) < 0.05, 'the pace jumped');
      before = motion.pace();
    }
  };
  run(MENU_MOTION.opensIn + 0.1, true);
  assert.ok(Math.abs(motion.pace() - MENU_MOTION.slowestPace) < 1e-9);
  assert.equal(motion.prism()!.openness, 1);
  run(MENU_MOTION.closesIn + 0.1, false);
  assert.equal(motion.pace(), 1);
  assert.equal(motion.prism(), undefined, 'a closed menu still asks for its picture');
});

test('for someone who asked for less motion nothing drifts and the colours are calmer', () => {
  const motion = createMenuMotion(() => true);
  for (let t = 0; t < 3; t += FRAME) motion.step(FRAME, true);
  assert.deepEqual(motion.prism(), { openness: MENU_MOTION.calmPrism, seconds: 0 });
});

test('what moves once a step glides between steps, turns the short way and never slides across a jump', () => {
  const glide = createInBetween(8, { stride: 8, turnsAt: 0, farthestMove: 5 });
  const at = (x: number, sign = 1) => new Float32Array([0, 0, 0, sign, sign * x, 0, 0, 0]);
  glide.mix(at(1), 1, 1, 0.5);
  assert.equal(glide.mix(at(2, -1), 1, 1 + STEP_SECONDS, 0.5)[4], -1.5);
  assert.equal(glide.mix(at(90), 1, 1 + 2 * STEP_SECONDS, 0.5)[4], 90);
  assert.equal(glide.mix(at(91), 1, 1 + 9 * STEP_SECONDS, 0.5)[4], 91);
});
