import assert from 'node:assert/strict';
import { test } from 'node:test';
import { farOff, timeTo } from '../src/app/space-words.ts';
import { aimedContact, contactAt, dialAxes, dialReach, RADAR, spotOnDial } from '../src/engine/world/index.ts';

const AXES = dialAxes([0, 0, -1], [0, 1, 0]);

test('what flies to the right stands on the right, what is above stands above, what is ahead stands ahead', () => {
  assert.ok(spotOnDial(contactAt('ship', [5000, 0, 0]), AXES).aside > 0);
  assert.ok(spotOnDial(contactAt('ship', [0, 5000, 0]), AXES).above > 0);
  assert.ok(spotOnDial(contactAt('ship', [0, 0, -5000]), AXES).ahead > 0);
});

test('the dial holds everything from its nearest to its farthest', () => {
  assert.equal(dialReach(0), 0);
  assert.equal(dialReach(RADAR.farthest * 2), 1);
  assert.ok(dialReach(1e4) < dialReach(1e6));
});

test('the contact nearest to the nose is the one told, and none when all are aside', () => {
  const [ahead, almost, behind] = [contactAt('saturn', [1, 0, -100]), contactAt('moon', [20, 0, -100]), contactAt('terra', [0, 0, 100])];
  assert.equal(aimedContact([almost, behind, ahead], [0, 0, -1])?.kind, 'saturn');
  assert.equal(aimedContact([behind], [0, 0, -1]), undefined);
});

test('distances and times are written short', () => {
  assert.deepEqual([farOff(40), farOff(2600), farOff(367000), farOff(3.2289e9)], ['40 m', '2,6 km', '367 km', '3,2 milliones km']);
  assert.deepEqual([timeTo(17.2), timeTo(600), timeTo(3 * 3600)], ['18 s', '10 min', '3 h']);
});
