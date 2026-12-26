import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { inksOf, landsAround, leadingLands, MIDNIGHT_INKS, MIDNIGHT_LOOK, midnightOver, midnightStrength, PLANET, SKY_FRAME, TERRAIN, type LandShares, type MidnightLand } from '../src/engine/world/index.ts';

const SEED = 7;
const NOWHERE: LandShares = { sand: 0, water: 0, snow: 0, meadow: 0, rock: 0 };
const only = (land: MidnightLand): LandShares => ({ ...NOWHERE, [land]: 1 });
const middleOf = (shares: LandShares): Vec3 => inksOf(leadingLands(shares))[1];
const standingAt = (up: Vec3): Vec3 => scale(up, PLANET.radius + TERRAIN.seaLevel);
const LEVEL_SUN = SKY_FRAME.home;
const AT_MIDNIGHT = scale(LEVEL_SUN, -1);

test('each land keeps its own hue at midnight', () => {
  const [sand, water, snow, meadow] = (['sand', 'water', 'snow', 'meadow'] as const).map((land) => middleOf(only(land)));
  assert.ok(sand![0] > sand![1] * 2 && sand![1] > sand![2] * 2, 'amber runs red, green, blue');
  assert.ok(water![2] > water![1] && water![1] > water![0], 'water is blue');
  assert.ok(meadow![1] > meadow![0] * 2 && meadow![1] > meadow![2] * 1.5 && meadow![2] > meadow![0] * 1.5, 'meadow is green, cooled by moonlight');
  assert.ok(Math.max(...snow!) < Math.min(...snow!) * 2, 'snow has almost no hue');
});

test('every land runs from near black to near white', () => {
  for (const land of Object.keys(MIDNIGHT_INKS) as MidnightLand[]) {
    const [dark, , pale] = inksOf(only(land));
    assert.ok(Math.max(...dark) < 0.02, `${land} is dark in front`);
    assert.ok(Math.max(...pale) > 0.9, `${land} is pale far away`);
  }
});

test('colours melt across a border without a jump', () => {
  const steps = 200;
  let before = middleOf(only('sand'));
  for (let step = 1; step <= steps; step += 1) {
    const water = step / steps;
    const now = middleOf({ ...NOWHERE, sand: 1 - water, water });
    assert.ok(length(sub(now, before)) < 0.04, `jump at ${water}`);
    before = now;
  }
});

test('midnight comes and goes with the hour and is left behind on the way to space', () => {
  assert.equal(midnightStrength(AT_MIDNIGHT, LEVEL_SUN, 2), MIDNIGHT_LOOK.strength);
  assert.equal(midnightStrength(LEVEL_SUN, LEVEL_SUN, 2), 0);
  assert.equal(midnightStrength(AT_MIDNIGHT, LEVEL_SUN, MIDNIGHT_LOOK.goneByMetres), 0);
  const steps = 720;
  let before = 0;
  for (let step = 0; step <= steps; step += 1) {
    const angle = (step / steps) * 2 * Math.PI;
    const up = add(scale(LEVEL_SUN, Math.cos(angle)), scale(SKY_FRAME.west, Math.sin(angle)));
    const now = midnightStrength(up, LEVEL_SUN, 2);
    if (step > 0) assert.ok(Math.abs(now - before) < 0.05, `jump at ${angle}`);
    before = now;
  }
});

test('the shares around any standing place are whole', () => {
  for (const up of [[1, 0, 0], [0, 1, 0], [0.3, -0.5, 0.8], [-0.7, 0.2, 0.1]] as const) {
    const shares = landsAround(standingAt(normalize(up)), SEED);
    const whole = Object.values(shares).reduce((sum, share) => sum + share, 0);
    assert.ok(Math.abs(whole - 1) < 1e-6);
  }
});

test('the colours belong to the land under the being, not under the camera', () => {
  const camera = scale(AT_MIDNIGHT, PLANET.radius + TERRAIN.seaLevel + 10);
  const near = midnightOver(camera, standingAt(AT_MIDNIGHT), LEVEL_SUN, SEED);
  const expected = inksOf(leadingLands(landsAround(standingAt(AT_MIDNIGHT), SEED)));
  assert.deepEqual([near.dark, near.middle, near.pale], [...expected]);
});
