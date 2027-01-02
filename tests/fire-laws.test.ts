/** @central Fire keeps to what was measured of real flames: its height, the speed of its gas and how often it puffs follow from its width and its heat alone. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRE_KINDS, FIRE_LAWS, FIRE_TANK, FLAME_WGSL, fireBodyOf, type FireKindName, flameHeight, flameOn, gasAge, gasHotterBy, gasSpeed, glowOf, joinedFires, LIFTED, packTankAir, puffsPerSecond, steadyHeight, TANK_AIR_FLOATS, tankOf } from '../src/engine/mappings/fire/index.ts';
import { FIRES_CARRIED } from '../src/engine/gpu/fire-fluid.ts';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import type { Vec3 } from '../src/engine/math/index.ts';

const GROUND = 3000;
const CAMP = [flameOn('campFire', [0, GROUND, 0]), flameOn('campFire', [0.3, GROUND, 0]), flameOn('campFire', [0, GROUND, 0.3])];
const near = (value: number, goal: number, share: number): void => assert.ok(Math.abs(value / goal - 1) < share, `${value} is not ${goal}`);

test('the three zones of McCaffrey meet without a step, in speed and in heat', () => {
  const { kilowatts } = FIRE_KINDS.hearth;
  for (const zone of [FIRE_LAWS.steadyBelow, FIRE_LAWS.flickersBelow]) {
    const height = zone * kilowatts ** 0.4;
    near(gasSpeed(height * 0.999, kilowatts), gasSpeed(height * 1.001, kilowatts), 0.01);
    near(gasHotterBy(height * 0.999, kilowatts), gasHotterBy(height * 1.001, kilowatts), 0.03);
  }
  near(gasSpeed(steadyHeight(kilowatts), kilowatts), 1.93 * kilowatts ** 0.2, 0.01);
});

test('a log that is given a share of a fire has the heat of its own height', () => {
  const { tall, across, kilowatts } = flameOn('hearth', [0, GROUND, 0], [0, GROUND, 0], 0.5);
  near(flameHeight({ across, kilowatts }), tall, 1e-6);
  assert.ok(kilowatts < FIRE_KINDS.hearth.kilowatts);
});

test('gas climbs as fast as its lift lets it fall upwards, less a tenth', () => {
  near(gasSpeed(0.2, FIRE_KINDS.hearth.kilowatts), 0.94 * Math.sqrt(2 * LIFTED * GRAVITY * 0.2), 0.01);
});

test('the age of gas is the time its speed takes it there', () => {
  const { kilowatts } = FIRE_KINDS.campFire;
  const STEPS = 20000;
  const tall = 1;
  const took = Array.from({ length: STEPS }, (_, nth) => tall / STEPS / gasSpeed(((nth + 0.5) * tall) / STEPS, kilowatts)).reduce((sum, one) => sum + one, 0);
  near(gasAge(tall, kilowatts), took, 0.01);
});

test('every kind of fire is as tall as its width and heat make it, and puffs at the rate of its width', () => {
  for (const name of Object.keys(FIRE_KINDS) as FireKindName[]) {
    const kind = FIRE_KINDS[name];
    assert.equal(kind.tall, flameHeight(kind));
    assert.equal(fireBodyOf([flameOn(name, [0, GROUND, 0])]).puffs, puffsPerSecond(kind.across));
  }
});

test('hotter soot is yellower and cooler soot redder', () => {
  const [crease, tongue, tip] = [FIRE_LAWS.glows.crease, FIRE_LAWS.glows.tongue, FIRE_LAWS.glows.tip].map(glowOf) as [Vec3, Vec3, Vec3];
  assert.ok(crease[1] > tongue[1] && tongue[1] > tip[1] && tip[1] > tip[2]);
});

test('time enters a flame once, multiplied by its steady pace alone', () => {
  assert.deepEqual([...FLAME_WGSL.matchAll(/seconds \*[^;]*|\* seconds[^;]*/g)].map(([found]) => found), ['seconds * body.stands.w']);
});

const steadyOf = (flames: typeof CAMP) => {
  const { stands, grown, own, puffs, steady } = fireBodyOf(flames);
  return { stands, grown, own, puffs, steady };
};

test('a flame that grows, shrinks or leans keeps its pace, so its flow never jumps however long one has played', () => {
  assert.deepEqual(steadyOf(CAMP.map((flame) => ({ ...flame, tall: flame.tall * 0.93, heat: 0.5, lean: [0.4, 0, 0] as const })).reverse()), steadyOf(CAMP));
});

test('the pattern of a flame is measured from where its fire stands, never from the box that swings with it', () => {
  const pattern = /fn flowingFire[\s\S]*?var fire/.exec(FLAME_WGSL)![0];
  assert.doesNotMatch(pattern, /body\.(middle\.xyz|half)|\.lean|camera/);
});

test('one who walks past sees the same flow as one who stands still', () => {
  assert.deepEqual(steadyOf([...joinedFires([CAMP[2]!, CAMP[0]!, CAMP[1]!])[0]!]), steadyOf(CAMP));
});

test('the air of the fluid is lifted by the measured heat, and feels a wind only when its fire moves', () => {
  const rows = new Float32Array(TANK_AIR_FLOATS);
  const tank = tankOf(CAMP);
  packTankAir(tank, tank, 0, 1 / FIRE_TANK.stepsPerSecond, GRAVITY, rows);
  assert.deepEqual([...rows.subarray(0, 3)].map(Math.abs), [0, 0, 0]);
  near(rows[4]! * tank.unit, LIFTED * GRAVITY, 1e-3);
});

test('the fluid of the fires near the eye never grows past what a picture can pay for', () => {
  const CELLS_A_SECOND = 6e6;
  const [wide, tall, deep] = FIRE_TANK.grid;
  assert.ok(FIRES_CARRIED.tanks * wide * tall * deep * FIRE_TANK.stepsPerSecond <= CELLS_A_SECOND);
});
