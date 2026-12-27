import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { createWindField, divergenceOf, type Mover, type WindField } from '../src/engine/physics/wind.ts';
import { anchorAt, directionOfCell, movedAnchor, northOf, WIND, WIND_CELL_FLOATS, WIND_MIDDLE, windBend, windCellOf, windSpeedAt } from '../src/engine/world/wind-params.ts';
import { localOf, ORIGIN, pointAt, SPHERE_RADIUS } from './support/terrains.ts';

const STEP = 1 / 60;
const SEED = 7;
const flat = (): number => SPHERE_RADIUS;
const standingAt = (position: Vec3): Mover => ({ position, velocity: [0, 0, 0] });

function blown(field: WindField, mover: Mover, seconds: number): WindField {
  for (let elapsed = 0; elapsed < seconds; elapsed += STEP) field.step(mover, STEP);
  return field;
}

function unpacked(field: WindField): { u: Float32Array; v: Float32Array } {
  const cells = field.cells();
  const u = new Float32Array(cells.length / WIND_CELL_FLOATS).map((_, i) => cells[i * WIND_CELL_FLOATS]!);
  const v = new Float32Array(cells.length / WIND_CELL_FLOATS).map((_, i) => cells[i * WIND_CELL_FLOATS + 1]!);
  return { u, v };
}

test('every cell maps to a direction and back', () => {
  const anchor = anchorAt(normalize([0.3, 0.8, -0.5]));
  for (const cell of [[0, 0], [WIND_MIDDLE, WIND_MIDDLE], [63, 12], [20.25, 41.5]] as const) {
    const back = windCellOf(anchor, directionOfCell(anchor, cell));
    assert.ok(Math.abs(back[0] - cell[0]) < 1e-6 && Math.abs(back[1] - cell[1]) < 1e-6);
  }
  assert.ok(Math.abs(dot(anchor.centre, anchor.east)) < 1e-9);
  assert.ok(Math.abs(length(northOf(anchor)) - 1) < 1e-9);
});

test('neighbouring cells are one cell of ground apart', () => {
  const anchor = anchorAt(ORIGIN);
  const a = scale(directionOfCell(anchor, [WIND_MIDDLE, WIND_MIDDLE]), SPHERE_RADIUS);
  const b = scale(directionOfCell(anchor, [WIND_MIDDLE + 1, WIND_MIDDLE]), SPHERE_RADIUS);
  assert.ok(Math.abs(length(sub(a, b)) - WIND.cellMetres) < 1e-3);
});

test('moving the anchor by whole cells keeps every cell on the same ground', () => {
  const anchor = anchorAt(ORIGIN);
  const moved = movedAnchor(anchor, 3, -2);
  const before = directionOfCell(anchor, [WIND_MIDDLE + 5, WIND_MIDDLE + 5]);
  const after = windCellOf(moved, before);
  assert.ok(Math.abs(after[0] - (WIND_MIDDLE + 2)) < 0.05 && Math.abs(after[1] - (WIND_MIDDLE + 7)) < 0.05);
});

test('over flat ground the wind blows near the speed the weather sets and gusts come and go', () => {
  const here = pointAt(0, 0);
  const field = createWindField(flat, ORIGIN, SEED);
  const speeds: number[] = [];
  for (let second = 0; second < 40; second++) speeds.push(length(blown(field, standingAt(here), 1).at(here)));
  const mean = speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length;
  const calm = Array.from({ length: 40 }, (_, second) => windSpeedAt(second + 1, SEED)).reduce((sum, speed) => sum + speed, 0) / 40;
  assert.ok(Math.abs(mean - calm) < calm * 0.35, `mean ${mean} against ${calm}`);
  assert.ok(Math.max(...speeds) - Math.min(...speeds) > calm * 0.15, `gusts span ${Math.min(...speeds)} to ${Math.max(...speeds)}`);
  assert.ok(Math.max(...speeds) < WIND.gale * 1.5);
});

test('the flow only spreads or gathers where air comes down, goes up or meets a slope', () => {
  const field = blown(createWindField(flat, ORIGIN, SEED), standingAt(pointAt(0, 0)), 10);
  const { u, v } = unpacked(field);
  let worst = 0;
  for (let y = 2; y < WIND.cells - 2; y++) for (let x = 2; x < WIND.cells - 2; x++) worst = Math.max(worst, Math.abs(divergenceOf(u, v, x, y)));
  assert.ok(worst < WIND.gustSource * 1.5, `divergence ${worst}`);
});

test('wind squeezed over a hill blows faster at the crest than on the approach', () => {
  const calm = createWindField(flat, ORIGIN, SEED);
  const along = localOf(normalize(calm.aloft()).map((value, axis) => value * 0.02 + ORIGIN[axis]!) as unknown as Vec3);
  const size = Math.hypot(along.east, along.north);
  const spot = (metres: number): Vec3 => pointAt((along.east / size) * metres, (along.north / size) * metres);
  const hill = (direction: Vec3): number => {
    const local = localOf(direction);
    return SPHERE_RADIUS + 14 * Math.exp(-(local.east ** 2 + local.north ** 2) / (2 * 14 ** 2));
  };
  const field = createWindField(hill, ORIGIN, SEED);
  let approach = 0;
  let crest = 0;
  for (let second = 0; second < 30; second++) {
    blown(field, standingAt(pointAt(0, 0)), 1);
    approach += length(field.at(spot(-30)));
    crest += length(field.at(spot(4)));
  }
  assert.ok(crest > approach * 1.15, `crest ${crest / 30}, approach ${approach / 30}`);
});

test('the field follows a traveller and stays whole', () => {
  const field = createWindField(flat, ORIGIN, SEED);
  for (let step = 0; step < 600; step++) field.step({ position: pointAt(step * 0.15, step * 0.1), velocity: [9, 6, 0] }, STEP);
  const there = pointAt(90, 60);
  const cell = windCellOf(field.anchor(), normalize(there));
  assert.ok(Math.abs(cell[0] - WIND_MIDDLE) <= 1.5 && Math.abs(cell[1] - WIND_MIDDLE) <= 1.5);
  assert.ok(field.cells().every(Number.isFinite));
  assert.ok(length(field.at(there)) > 0.5);
});

test('a runner drags the air along', () => {
  const still = blown(createWindField(flat, ORIGIN, SEED), standingAt(pointAt(0, 0)), 3);
  const running = createWindField(flat, ORIGIN, SEED);
  const against = scale(normalize(running.aloft()), -9);
  blown(running, { position: pointAt(0, 0), velocity: against }, 3);
  const heading = normalize(against);
  assert.ok(dot(running.at(pointAt(0, 0)), heading) > dot(still.at(pointAt(0, 0)), heading) + 2);
});

test('a jump to the far side of the world starts the air afresh there', () => {
  const field = blown(createWindField(flat, ORIGIN, SEED), standingAt(pointAt(0, 0)), 1);
  const far: Vec3 = [0, -SPHERE_RADIUS, 0];
  field.step(standingAt(far), STEP);
  assert.ok(dot(field.anchor().centre, normalize(far)) > 0.999);
  assert.ok(field.cells().every(Number.isFinite));
});

test('a gale builds up over a few seconds and dies down again', () => {
  const here = pointAt(0, 0);
  const field = createWindField(flat, ORIGIN, SEED);
  field.blowHard(true);
  blown(field, standingAt(here), WIND.rampSeconds * 4);
  assert.ok(length(field.aloft()) > length(createWindField(flat, ORIGIN, SEED).aloft()) * 3.5);
  assert.ok(length(field.at(here)) > WIND.breeze * 2);
  field.blowHard(false);
  blown(field, standingAt(here), WIND.rampSeconds * 6);
  assert.ok(length(field.at(here)) < windSpeedAt(WIND.rampSeconds * 10, SEED) * 2.5);
});

test('the same seed blows the same wind', () => {
  const run = (): Float32Array => blown(createWindField(flat, ORIGIN, SEED), standingAt(pointAt(3, 4)), 2).cells().slice();
  assert.deepEqual(run(), run());
});

test('grass bends more in stronger wind without ever lying fully flat', () => {
  assert.equal(windBend(0), 0);
  assert.ok(windBend(WIND.breeze) < windBend(WIND.gale) && windBend(WIND.gale) < 1);
});

test('the simulation carries the wind with the being wherever it is sent', () => {
  const ground = { under: () => ({ radius: SPHERE_RADIUS }) };
  const simulation = createSimulation(ground, ORIGIN);
  simulation.teleport([0, 1, 0]);
  for (let step = 0; step < 4; step++) simulation.step({ forward: 0, turn: 0 }, STEP);
  assert.ok(dot(simulation.wind.anchor().centre, [0, 1, 0]) > 0.999);
  assert.ok(length(simulation.wind.at(simulation.walker().position)) > 0.5);
});

test('on a far larger ball the cells of the wind stay as small as here', () => {
  const large = 4767;
  const field = createWindField(() => large, normalize([0.2, 0.9, 0.3]), 3);
  const anchor = field.anchor();
  const [here, beside] = [0, 1].map((cell) => scale(directionOfCell(anchor, [WIND_MIDDLE + cell, WIND_MIDDLE]), large)) as [Vec3, Vec3];
  assert.ok(Math.abs(length(sub(here, beside)) - WIND.cellMetres) < 0.01);
  assert.equal(anchor.radius, large);
});
