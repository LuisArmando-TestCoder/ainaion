/** @central Holds the villages in the walls of the rift to their rules: every village has its windows, each lies on bare steep wall and never on a root, no two crowd each other, and the same world always cuts the same ones. Each is a real opening: its stone shows its face before the wall and is rooted in it, a room fits behind it, and no room reaches into the next. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutWindows, WALL_WINDOW_FITS, WALL_WINDOW_FLOATS } from '../src/engine/mesh/roots/wall-windows.ts';
import { WINDOW_FRAME, WINDOW_PART, windowFrame } from '../src/engine/mesh/roots/window-frame.ts';
import { gorgeStone, intoWall } from '../src/engine/world/roots/gorge.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';
import { asideOf, ROOM_BEHIND, WINDOW_SHAPE } from '../src/engine/world/roots/window-shape.ts';
import { holdsWindow, villagePlaces, villageShare, WALL_VILLAGES } from '../src/engine/world/roots/wall-villages.ts';

const [TALL, WIDE] = [24, 56] as const;

function skinOfWalls(): Parameters<typeof cutWindows>[0] {
  const places = villagePlaces();
  const spots = places.flatMap(({ side, y, z }) => Array.from({ length: TALL * WIDE }, (_, index): Spot => {
    const [high, along] = [y - 12 + (index % TALL), z - 28 + Math.floor(index / TALL)];
    let [air, wall] = [0, 260];
    for (let halving = 0; halving < 24; halving++) {
      const middle = (air + wall) / 2;
      if (gorgeStone(side * middle, high, along) < 0) air = middle;
      else wall = middle;
    }
    return [side * wall, high, along];
  }));
  const triangles = spots.flatMap((_, corner) => (corner % TALL === TALL - 1 || corner % (TALL * WIDE) >= TALL * (WIDE - 1) ? [] : [corner, corner + 1, corner + TALL, corner + 1, corner + TALL + 1, corner + TALL]));
  return { corners: Float32Array.from(spots.flat()), normals: Float32Array.from(spots.flatMap(([x]) => [-Math.sign(x), 0, 0])), triangles: Uint32Array.from(triangles) };
}

const skin = skinOfWalls();
const windows = cutWindows(skin);
const spots = Array.from({ length: windows.length / WALL_WINDOW_FLOATS }, (_, index) => [...windows.subarray(index * WALL_WINDOW_FLOATS, index * WALL_WINDOW_FLOATS + 3)] as unknown as Spot);

test('every village has all its windows', () => {
  for (const place of villagePlaces()) assert.equal(spots.filter((spot) => villageShare(place, spot) > 0).length, WALL_VILLAGES.windows);
});

test('every window lies on the wall and not on what grows from it', () => {
  for (const spot of spots) assert.ok(Math.abs(intoWall(...spot)) < 30 && holdsWindow(spot, 0), `${spot}`);
  assert.ok(!holdsWindow([0, 0, 100], 0));
  assert.ok(!holdsWindow(spots[0]!, 0.9));
});

test('no two windows crowd each other', () => {
  spots.forEach((one, index) => spots.slice(index + 1).forEach((other) => assert.ok(Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]) >= WALL_VILLAGES.apart - 1e-3)));
});

test('the same skin always gets the same windows', () => assert.deepEqual(cutWindows(skin), windows));

interface Cut {
  readonly at: Spot;
  readonly out: readonly [number, number];
  readonly size: number;
  readonly front: number;
  readonly rear: number;
  readonly aside: readonly [left: number, right: number];
}

const cuts = spots.map((at, index): Cut => {
  const [outX, outZ, size, front, rear, left, right] = [...windows.subarray(index * WALL_WINDOW_FLOATS + 4, index * WALL_WINDOW_FLOATS + 11)] as [number, number, number, number, number, number, number];
  return { at, out: [outX, outZ], size, front, rear, aside: [left, right] };
});

test('the stone of a window shows its face before the wall and is rooted behind it', () => {
  for (const { front, rear } of cuts) {
    assert.ok(front >= WINDOW_SHAPE.proud - 1e-6 && rear <= -WINDOW_SHAPE.rooted + 1e-6);
    assert.ok(front - rear < WALL_WINDOW_FITS.uneven + WINDOW_SHAPE.proud + WINDOW_SHAPE.rooted, `${front - rear} metres of stone`);
  }
});

test('a room is wider than its window', () => {
  for (const { size, aside } of cuts) assert.ok(Math.min(...aside) > WINDOW_SHAPE.half * size + 0.1);
  assert.ok(WINDOW_SHAPE.glassAt < WINDOW_SHAPE.wall && ROOM_BEHIND.ceiling > WINDOW_SHAPE.tall * 1.3);
});

test('rooms side by side do not reach into each other', () => {
  cuts.forEach((own, index) => cuts.slice(index + 1).forEach((other) => {
    const isBeside = own.out[0] === other.out[0] && own.out[1] === other.out[1] && Math.abs(own.at[1] - other.at[1]) < 1 && Math.hypot(own.at[0] - other.at[0], own.at[2] - other.at[2]) < 6;
    if (!isBeside) return;
    const away = asideOf(own, other.at[0], other.at[2]);
    const reach = away > 0 ? own.aside[1] + other.aside[0] : own.aside[0] + other.aside[1];
    assert.ok(reach <= Math.abs(away) + 1e-3, `${reach} metres of rooms in ${Math.abs(away)}`);
  }));
});

test('the stone leaves the opening free and the opening is whole', () => {
  const body = windowFrame();
  let open = 0;
  for (let at = 0; at < body.length; at += WINDOW_FRAME.floats * 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => [...body.subarray(at + corner * WINDOW_FRAME.floats, at + (corner + 1) * WINDOW_FRAME.floats)]) as [number[], number[], number[]];
    if (a[7] !== WINDOW_PART.opening) continue;
    open += Math.abs((b[0]! - a[0]!) * (c[1]! - a[1]!) - (c[0]! - a[0]!) * (b[1]! - a[1]!)) / 2;
  }
  const { half, tall } = WINDOW_SHAPE;
  const whole = 2 * half * (tall - half) + (Math.PI * half * half) / 2;
  assert.ok(Math.abs(open - whole) < whole * 0.01, `${open} of ${whole} square metres`);
});

test('from afar a frame is less than half its stones', () => {
  assert.ok(windowFrame('afar').length * 2 < windowFrame('near').length);
});
