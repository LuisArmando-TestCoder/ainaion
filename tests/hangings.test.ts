/** @central The cloths and chimes of the temple: a cloth comes to rest, hangs in an arch over the heads and never stands before a window; the chimes answer with an echo that only ever fades and ends in true silence; and the way from the door inward goes evenly from the tube to the hall. */
import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flurryOf, hallMix } from '../src/app/audio/chime-voice.ts';
import { echoGain, HALL_ECHO, hallEcho } from '../src/app/audio/enclosed-echo.ts';
import type { Vec3 } from '../src/engine/math/index.ts';
import { DRAPE, drapeCloth } from '../src/engine/physics/cloth-drape.ts';
import { createRng } from '../src/engine/rng/index.ts';
import { CHIMES, CLOTHS, cuts, HANGINGS, hungAt, isGlazed, packDrapes, type Pane, SHRINE, SHRINE_WINDOWS, unpackDrapes } from '../src/engine/world/index.ts';
import { STAINED_GLASS_WGSL } from '../src/engine/gpu/shaders/stained-glass.wgsl.ts';
import { templeWgsl } from '../src/engine/gpu/shaders/temple.wgsl.ts';

const drapes = cuts.map(drapeCloth);
const { hall, gallery } = SHRINE;
const hung = CLOTHS.map((cloth) => {
  const { points } = drapes[cloth.cut]!;
  return Array.from({ length: points.length / 3 }, (_, index) => hungAt(cloth, [points[index * 3]!, points[index * 3 + 1]!, points[index * 3 + 2]!]));
});

test('a cloth hangs as an arch: between its rods it sinks well below both, yet stays over every head', () => {
  cuts.forEach((cut, index) => {
    const { points } = drapes[index]!;
    const middle: number[] = [];
    for (let at = 0; at < points.length; at += 3) if (Math.abs(points[at]! - cut.reach / 2) < 0.2) middle.push(points[at + 1]!);
    assert.ok(Math.max(...middle) < -cut.drop - 0.3, 'it sinks');
  });
  for (const [index, points] of hung.entries()) {
    const { axis } = CLOTHS[index]!;
    const wall = (axis === 'front' ? hall.front : hall.side) - HANGINGS.offWall;
    for (const [x, height, z] of points) {
      const out = Math.abs(axis === 'front' ? x : z);
      assert.ok(out <= wall + 0.05, 'clear of the wall');
      if (out < wall - 0.35) assert.ok(height > gallery.level + 2.3);
      else assert.ok(height > gallery.level + 1.4);
    }
  }
});

test('no cloth stands before a window, seen from the floor of the hall or from the other gallery', () => {
  const windows: { readonly at: Vec3 }[] = [];
  const add = (panes: readonly Pane[], place: (along: number, height: number) => Vec3): void => {
    for (const pane of panes.filter(isGlazed)) for (const across of [-0.7, 0, 0.7]) for (const up of [0.15, 0.4, 0.62]) windows.push({ at: place(pane.along + across * pane.half, pane.low + up * pane.tall) });
  };
  for (const sign of [1, -1]) add(SHRINE_WINDOWS.highAside, (along, height) => [along, height, sign * hall.side]);
  add(SHRINE_WINDOWS.highBack, (along, height) => [-hall.front, height, along]);
  add(SHRINE_WINDOWS.highFront, (along, height) => [hall.front, height, along]);
  const eyes: Vec3[] = [[0, 1.65, 0], [3, 1.65, 1.5], [-2, 1.65, -1.5], [7.8, 1.65, 0]];
  const near = 0.075;
  let hidden = 0;
  for (const eye of eyes) {
    for (const { at } of windows) {
      const way = at.map((value, axis) => value - eye[axis]!) as unknown as Vec3;
      const whole = Math.hypot(...way);
      const isHidden = hung.some((points) => points.some((point) => {
        const from = point.map((value, axis) => value - eye[axis]!) as unknown as Vec3;
        const along = (from[0] * way[0] + from[1] * way[1] + from[2] * way[2]) / whole;
        return along > 0 && along < whole && Math.hypot(from[0] - (way[0] * along) / whole, from[1] - (way[1] * along) / whole, from[2] - (way[2] * along) / whole) < near;
      }));
      if (isHidden) hidden += 1;
    }
  }
  assert.equal(hidden, 0, `${hidden} of ${eyes.length * windows.length} looks`);
});

test('the shape found for a cloth is a shape at rest, the same every time, and survives packing', () => {
  assert.deepEqual(drapeCloth(cuts[2]!).points, drapes[2]!.points);
  const longer = 2 * HANGINGS.spacing;
  for (const { rows, points } of drapes) {
    const columns = HANGINGS.across + 1;
    for (let row = 0; row + 1 < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const [a, b] = [(row * columns + column) * 3, ((row + 1) * columns + column) * 3];
        const metres = Math.hypot(points[b]! - points[a]!, points[b + 1]! - points[a + 1]!, points[b + 2]! - points[a + 2]!);
        assert.ok(metres < longer * 0.6, `a thread is ${metres.toFixed(3)} m long`);
      }
    }
  }
  assert.ok(DRAPE.keeps < 1);
  unpackDrapes(packDrapes(drapes)).forEach(({ rows, points }, index) => {
    assert.equal(rows, drapes[index]!.rows);
    points.forEach((value, at) => assert.ok(Math.abs(value - drapes[index]!.points[at]!) <= HANGINGS.unit));
  });
});

test('no pattern has four or six equal arms, so none can be read as a cross or a six-pointed star', () => {
  for (const code of [templeWgsl(firstPlan(7)), STAINED_GLASS_WGSL]) {
    for (const [, petals] of code.matchAll(/(?:petalled|roundel)\([^;]*?, (\d+)\.0(?:\)|, )/g)) assert.ok(Number(petals) % 2 === 1, `${petals} petals`);
  }
});

test('the echo of the hall feeds back below its own strength, only fades, and ends in true silence', () => {
  for (const delay of HALL_ECHO.delays) assert.ok(echoGain(delay) > 0.9 && echoGain(delay) < 1);
  const rate = 12000;
  const [left, right] = hallEcho(rate, createRng(3));
  assert.equal(left.length, rate * HALL_ECHO.seconds);
  const loud = Array.from({ length: HALL_ECHO.seconds }, (_, second) => [left, right].reduce((sum, side) => sum + side.subarray(second * rate, (second + 1) * rate).reduce((all, value) => all + value * value, 0), 0));
  loud.slice(1).forEach((energy, index) => assert.ok(energy < loud[index]!, `second ${index + 1}`));
  assert.ok(loud[4]! > 1e-5 * loud[0]!, 'it lingers');
  for (const side of [left, right]) {
    assert.ok(Math.abs(side.at(-1)!) === 0);
    assert.ok(side.subarray(-rate / 10).every((value) => Math.abs(value) < 1e-5));
  }
});

test('deeper into the temple one hears less of the tube and more of the hall, without a jump', () => {
  let before = hallMix(20);
  for (let front = 19.9; front > -9.5; front -= 0.1) {
    const mix = hallMix(front);
    assert.ok(mix.dry <= before.dry && mix.wet >= before.wet);
    assert.ok(before.dry - mix.dry < 0.03 && mix.wet - before.wet < 0.03);
    before = mix;
  }
  assert.ok(hallMix(13).dry > 5 * hallMix(13).wet && before.wet > 3 * before.dry);
});

test('chimes hang at the entrance and inside, out of reach of a head, and tinkle in small flurries', () => {
  assert.ok(CHIMES.some(({ at }) => at[0] > hall.front) && CHIMES.some(({ at }) => at[0] < 0));
  for (const { at } of CHIMES) assert.ok(at[1] - 1.2 > 2.1);
  const random = createRng(5);
  for (let round = 0; round < 200; round++) {
    const strikes = flurryOf(random, 7);
    assert.ok(strikes.length >= 2 && strikes.length <= 5);
    strikes.forEach(({ tube, delay, strength }) => assert.ok(tube >= 0 && tube < 7 && delay < 3 && strength <= 1));
  }
});
