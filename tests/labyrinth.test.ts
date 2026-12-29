/** @central The labyrinth round the ways of the rift: that its two halves never meet, that every limb runs from stone to stone and stays out of the way, that it towers over whoever walks, and that the way itself winds without crossing itself. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planRoots, RIFT, type Root, ROOTS, type Spot } from '../src/engine/world/index.ts';
import { intoWall } from '../src/engine/world/roots/gorge.ts';
import { HOTEL_NAMES } from '../src/engine/world/hotel/hotel-measures.ts';
import { metresToHotel } from '../src/engine/world/hotel/hotel-mouth.ts';
import { gyroidLattice, LIMB_SHARE } from '../src/engine/world/nets/gyroid.ts';
import { walkedOn } from '../src/engine/world/nets/thread.ts';
import { doorOf, HOTEL_PATH, HOTEL_WAYS, LABYRINTH, RIFT_CLEAR } from '../src/engine/world/roots/rift-nets.ts';
import { CROSSES_ITSELF_FROM, windingWay } from '../src/engine/world/roots/winding-way.ts';
import { floorUnder } from '../src/engine/world/roots/root-plan.ts';

const { roots, toHotels, way, climb, descent, pass } = planRoots();
const limbs = roots.filter(({ kind }) => kind === 'limb');
const walked = roots.filter(({ kind }) => kind === 'way' || kind === 'strand');
const apart = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const metresOf = ({ points }: Root): number => points.slice(1).reduce((sum, { at }, index) => sum + apart(at, points[index]!.at), 0);
const LATTICE = gyroidLattice([[0, 0, 0], [4, 4, 4]]);

test('three limbs leave every knot, all of one length', () => {
  const { knots, limbs: edges } = LATTICE;
  const inner = knots.flatMap((knot, index) => (knot.every((share) => share > 1 && share < 3) ? [index] : []));
  for (const knot of inner) assert.equal(edges.filter(({ from, to }) => from === knot || to === knot).length, 3);
  for (const { from, to } of edges) assert.ok(Math.abs(apart(knots[from]!, knots[to]!) - LIMB_SHARE) < 1e-9);
});

test('the two labyrinths wind through each other and never meet', () => {
  const alongLimbs = (mirrored: 1 | -1): Spot[] => LATTICE.limbs.flatMap(({ from, to }) => [0, 0.25, 0.5, 0.75].map((share) => [0, 1, 2].map((axis) => {
    const [a, b] = [LATTICE.knots[from]![axis]!, LATTICE.knots[to]![axis]!];
    return mirrored === 1 ? a + (b - a) * share : 4 - a - (b - a) * share;
  }) as unknown as Spot));
  const [own, others] = [alongLimbs(1), alongLimbs(-1)];
  const inner = own.filter((at) => at.every((share) => share > 1 && share < 3));
  const nearest = inner.map((at) => others.reduce((least, there) => Math.min(least, apart(at, there)), Infinity));
  assert.ok(Math.min(...nearest) > 0.25 && Math.max(...nearest) < 0.6, `${Math.min(...nearest)} to ${Math.max(...nearest)} of a cell apart`);
});

test('every limb runs from stone to stone: it ends in a wall, in the floor or at another limb', () => {
  const near = LABYRINTH.girth.low;
  const ends = limbs.map(({ points }) => [points[0]!.at, points.at(-1)!.at]);
  const loose = ends.flatMap((own, limb) => own.filter((at) => intoWall(...at) < 0 && at[1] > floorUnder(at[0], at[2]) && !ends.some((others, other) => other !== limb && others.some((there) => apart(at, there) < near))));
  assert.deepEqual(loose, []);
});

test('the strands that lead off from the ways lead on into the net, and nearly none ends in the air', () => {
  const strands = roots.filter(({ kind }) => kind === 'strand');
  const isHeld = (at: Spot, own: Root): boolean => intoWall(...at) > 0 || at[1] < floorUnder(at[0], at[2]) || roots.some((other) => other !== own && other.points.some((point) => apart(point.at, at) < point.girth + ROOTS.terrace.rise));
  const loose = strands.filter((strand) => !isHeld(strand.points.at(-1)!.at, strand));
  assert.ok(loose.length <= strands.length * 0.05, `${loose.length} of ${strands.length} strands end in the air`);
  for (const link of roots.filter(({ kind }) => kind === 'link')) assert.ok(isHeld(link.points.at(-1)!.at, link));
});

test('no limb crosses a way, or stands before the caves', () => {
  const { middle, keeps } = LABYRINTH.clear;
  const hearts = walkedOn(walked).map(({ at, top }): Spot => [at[0], top + middle, at[2]]);
  for (const { points } of limbs) for (const { at } of points) {
    assert.ok(hearts.every((heart) => apart(heart, at) > keeps - ROOTS.terrace.rise), `at ${at.map(Math.round).join()}`);
    assert.ok(apart(at, pass) > RIFT_CLEAR.pass.limbs - ROOTS.terrace.rise);
  }
});

test('a root path leads from a way to the door of every hotel, gently and with nothing in the way', () => {
  toHotels.forEach(({ points }, nth) => {
    const hotel = HOTEL_NAMES[nth]!;
    const leaves = { way, climb }[HOTEL_WAYS[hotel].leaves];
    assert.ok(leaves.points.some(({ at }) => apart(at, points[0]!.at) < ROOTS.terrace.rise));
    assert.ok(apart(points.at(-1)!.at, doorOf(hotel).sill) < ROOTS.terrace.rise);
    for (const [index, { at }] of points.slice(1).entries()) {
      const before = points[index]!.at;
      const steep = Math.abs(at[1] - before[1]) / Math.hypot(at[0] - before[0], at[2] - before[2]);
      assert.ok(steep < HOTEL_PATH.steepest + 0.02, `${steep.toFixed(2)} steep at ${at.map(Math.round).join()}`);
    }
  });
  for (const { points } of limbs) for (const { at } of points) assert.ok(metresToHotel(at) >= RIFT_CLEAR.hotel.limbs, `a limb before a hotel at ${at.map(Math.round).join()}`);
});

test('wherever one walks down, limbs arch overhead and stand on every side as far as the haze lets one see', () => {
  const seenWithin = 75;
  const middles = limbs.flatMap(({ points }) => points.map(({ at }) => at));
  const steps = way.points.filter((_, index) => index % 6 === 0).map(({ at }) => at);
  for (const step of steps) {
    const near = middles.filter((at) => apart(at, step) < seenWithin);
    const overhead = near.filter((at) => at[1] > step[1] + 14 && Math.hypot(at[0] - step[0], at[2] - step[2]) < 45);
    assert.ok(overhead.length > 12, `${overhead.length} pieces overhead at ${step.map(Math.round).join()}`);
    const sides = new Set(near.map((at) => Math.floor(((Math.atan2(at[0] - step[0], at[2] - step[2]) / Math.PI + 1) / 2) * 5.999)));
    assert.ok(sides.size >= 5, `limbs on ${sides.size} of 6 sides at ${step.map(Math.round).join()}`);
  }
});

test('the way in lies about halfway down, and the way winds far longer than its round without crossing itself', () => {
  assert.ok(Math.abs(RIFT.sunk / ROOTS.floor - 0.5) < 0.08);
  const round = ROOTS.way.turns * 2 * Math.PI * ((ROOTS.way.reach[0] + ROOTS.way.reach[1]) / 2);
  assert.ok(metresOf(way) > round * 1.3, `${metresOf(way).toFixed()} m for a round of ${round.toFixed()} m`);
  for (const winding of [way, climb]) winding.points.forEach(({ at, girth }, index) => winding.points.slice(index + 12).forEach((other) => assert.ok(apart(at, other.at) > girth * 1.6, `it meets itself at ${at.map(Math.round).join()}`)));
  assert.ok(descent.points[0]!.at[1] < RIFT.sunk);
});

test('a meander comes back to its middle line, and one that would cross itself is refused', () => {
  const course = windingWay({ after: 0.2, bends: 3, swing: 1 }, 300, 600);
  assert.ok(Math.abs(course.at(-1)!.aside) < 1 && Math.abs(course.at(-1)!.ahead - 1) < 1e-9);
  assert.ok(course.slice(0, 120).every(({ aside }) => aside === 0));
  assert.throws(() => windingWay({ after: 0, bends: 3, swing: CROSSES_ITSELF_FROM }, 300, 600), /crosses itself/);
});
