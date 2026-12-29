import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { MAY_SET_DOWN, noSnaps } from '../lint/no-snaps.js';

const linter = new Linter();
const config = [{ plugins: { ainaion: { rules: { 'no-snaps': noSnaps } } }, rules: { 'ainaion/no-snaps': 'error' } }] as unknown as Linter.Config[];
const problemsIn = (code: string): number => linter.verify(code, config).length;

test('a passage that sets the being down at its other end is refused', () => {
  assert.equal(problemsIn('const enterTunnel = () => { simulation.teleport(farEnd); };'), 1);
  assert.equal(problemsIn('const enterTunnel = () => { room.simulation.carry(passage); };'), 1);
  assert.equal(problemsIn('simulation.embody(other);'), 1);
});

test('portals and arrivals may set it down, and what is not the being may go where it likes', () => {
  assert.equal(problemsIn('const travel = createPortalTravel(pair, [(passage) => simulation.carry(passage)]);'), 0);
  assert.equal(problemsIn('const standAt = (place) => { simulation.teleport(place); };'), 0);
  assert.equal(problemsIn('camera.carry(passage); simulation.step(intent, seconds);'), 0);
});

test('the list of those who may only shrinks', () => assert.ok(MAY_SET_DOWN.length <= 5));
