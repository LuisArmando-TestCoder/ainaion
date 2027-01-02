/** @central Holds that whoever lies against a tree asks only the wood that can reach it, and is told the same as by the whole tree, however the wind carries the boughs. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOSE_BY, closeBy, isWithin, type LayeredBody, postOf, together, yielding } from '../src/engine/mappings/collision/index.ts';
import { type Capsule, gapTo } from '../src/engine/math/capsule.ts';
import { sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { diceOf } from '../src/engine/world/dice.ts';

const BOUGHS = 40;
const SWAYS = 0.15;
const THICK = 0.08;
const LOOKS_ROUND: readonly Vec3[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x * 0.07, y * 0.07, z * 0.07])));

const boughAt = (nth: number): Capsule => ({ from: [0, nth * 0.05, 0], to: [Math.cos(nth * 2.4) * 3, 1 + nth * 0.08, Math.sin(nth * 2.4) * 3], radius: THICK });
const trulyOutside = (at: Vec3, share: number): number => Math.min(...Array.from({ length: BOUGHS }, (_, nth) => gapTo(boughAt(nth), sub(at, [SWAYS * share, 0, 0]))));

function blownTree(): { readonly whole: LayeredBody; readonly asked: () => number; readonly blowTo: (share: number) => void } {
  let [asked, blown] = [0, 0];
  const boughs = Array.from({ length: BOUGHS }, (_, nth) => {
    const { from, to, radius } = boughAt(nth);
    const bough = postOf(from, to, radius);
    const counted: LayeredBody = { ...bough, outside: (at, within) => { asked += 1; return bough.outside(at, within); } };
    return yielding(counted, { farthest: SWAYS, most: () => SWAYS * Math.abs(blown), shiftAt: () => [SWAYS * blown, 0, 0] });
  });
  return { whole: together(boughs), asked: () => asked, blowTo: (share) => void (blown = share) };
}

test('the few parts near a place answer as the whole tree does, at every moment of the wind', () => {
  const { whole, blowTo } = blownTree();
  const few = closeBy(whole, () => moment);
  const dice = diceOf(5, 1);
  let [inside, moment] = [0, 0];
  for (let nth = 0; nth < 6000; nth++) {
    const share = Math.sin(nth * 0.7);
    blowTo(share);
    moment = nth;
    const at: Vec3 = [(dice() - 0.5) * 3, dice() * 4, (dice() - 0.5) * 3];
    assert.equal(isWithin(few, at), isWithin(whole, at), `side of ${at.join()}`);
    for (const within of [0.02, CLOSE_BY.reaches, 0.6]) {
      const [told, real] = [few.outside(at, within), trulyOutside(at, share)];
assert.ok(Math.abs(told) <= Math.abs(real) + 1e-9, `${told} claims more room than the ${real} there is, ${within} ${whole.outside(at, within)}`);
if (real > 0) assert.ok(told > 0, `no room where there is some at ${at.join()}`);
    }
    inside += isWithin(whole, at) ? 1 : 0;
  }
  assert.ok(inside > 20, `only ${inside} of the places lie in wood`);
});

test('lying against a trunk asks a few boughs and not all of them', () => {
  const { whole, asked } = blownTree();
  const askRound = (body: LayeredBody): number => {
    const before = asked();
    for (let step = 0; step < 10; step++) for (const [x, y, z] of LOOKS_ROUND) isWithin(body, [0.9 + x, 1.1 + y, z]);
    return asked() - before;
  };
  const [all, few] = [askRound(whole), askRound(closeBy(whole, () => 0))];
  assert.ok(few * 4 < all, `${few} questions beside ${all}`);
});
