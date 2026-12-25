import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, type Vec3, normalize, scale } from '../src/engine/math/index.ts';
import { FIRST_HOME, localClock, mountOf, SKY_FRAME, timeZoneAt, WORLD_SEED } from '../src/engine/world/index.ts';

const west = (hours: number): Vec3 => {
  const angle = (hours * Math.PI) / 12;
  return normalize(add(scale(SKY_FRAME.home, Math.cos(angle)), scale(SKY_FRAME.west, Math.sin(angle))));
};
const zoneAt = (position: Vec3): string => timeZoneAt(position, FIRST_HOME, WORLD_SEED);

test('home keeps home time, and its zone says how far the hour elsewhere is from it', () => {
  assert.equal(zoneAt(FIRST_HOME), 'Home time');
  assert.equal(zoneAt(west(3)), 'Home \u22123 h');
  assert.equal(zoneAt(west(-5)), 'Home +5 h');
  assert.equal(zoneAt(west(12)), 'Home \u00b112 h');
  const ahead = localClock(west(-5), 0).hour - localClock(FIRST_HOME, 0).hour;
  assert.ok(Math.abs(((ahead + 24) % 24) - 5) < 1e-9);
  assert.equal(timeZoneAt(west(-5), west(-5), WORLD_SEED), 'Home time');
  assert.equal(timeZoneAt(west(-11), west(11), WORLD_SEED), 'Home \u22122 h');
});

test('the great mountain and the South Pole go by their names', () => {
  assert.equal(zoneAt(mountOf(WORLD_SEED)!.up), 'Mount Olympus');
  assert.equal(zoneAt(scale(SKY_FRAME.axis, -1)), 'South Pole');
});
