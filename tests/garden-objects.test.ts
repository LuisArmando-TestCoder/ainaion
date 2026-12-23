/** @central Garden lamp posts and pond lanterns keep the proportions and the light schedule that make them read as lamps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GARDEN_FURNITURE, GARDEN_OBJECT_KINDS, GARDEN_OBJECT_LAYER, GARDEN_OBJECTS } from '../src/engine/world/garden-objects.ts';
import { loftBounds } from '../src/engine/world/loft.ts';
import { SOLIDS } from '../src/engine/world/solid-set.ts';
import { STREET_LAMP } from '../src/engine/world/street-lamp.ts';
import { TORII } from '../src/engine/world/torii.ts';
import { GARDENS } from '../src/engine/world/garden-sites.ts';

const partsOf = (kind: (typeof GARDEN_OBJECT_KINDS)[number]) => GARDEN_FURNITURE[kind].parts.map((part) => loftBounds(part.shape));

const STANDING = GARDEN_OBJECT_KINDS.filter((kind) => kind !== 'lantern' && kind !== 'lamp light');

test('every kind stands on the ground with no gap under it, and only lanterns glow', () => {
  for (const kind of STANDING) {
    assert.ok(Math.min(...partsOf(kind).map((part) => part.low[1])) < 0.001, `${kind} floats`);
  }
  const glowing = GARDEN_OBJECT_KINDS.filter((kind) => GARDEN_FURNITURE[kind].parts.some((part) => part.matter === 'lamp'));
  assert.deepEqual(glowing, ['pond lantern', 'lantern']);
});

test('the street lamp hangs its light above the being, in a lantern wider at the eaves than at the foot', () => {
  const light = GARDEN_FURNITURE.lantern.parts.find((part) => part.matter === 'lamp')!;
  assert.ok(loftBounds(light.shape).low[1] > 2.2);
  assert.ok(STREET_LAMP.eavesHalf > 1.5 * STREET_LAMP.footHalf);
});

test('only the lantern flies: its iron post stays planted, and at night the lantern rests on it with no gap', () => {
  assert.equal(GARDEN_FURNITURE.lantern.motion, 'float');
  assert.equal(GARDEN_FURNITURE['lamp post'].motion, 'still');
  const top = Math.max(...partsOf('lamp post').map((part) => part.high[1]));
  const foot = Math.min(...partsOf('lantern').map((part) => part.low[1]));
  assert.ok(Math.abs(top - STREET_LAMP.lanternFoot) < 0.05, `the post ends at ${top}`);
  assert.ok(foot <= top && foot > STREET_LAMP.ladderBarHeight, `the lantern starts at ${foot}, the post ends at ${top}`);
});

test('the being walks through the torii: pillars clear the gate, and the rope and streamers hang above its head', () => {
  for (const { low, high } of partsOf('garden gate')) {
    const overThePath = low[2] < GARDENS.gateHalfWidth && high[2] > -GARDENS.gateHalfWidth;
    assert.ok(!overThePath || low[1] > 1.9, `something hangs at ${low[1]} m over the path`);
  }
});

test('the torii sweeps up at both ends and its pillars lean in', () => {
  const roof = partsOf('garden gate').reduce((highest, part) => (part.high[1] > highest.high[1] ? part : highest));
  assert.ok(roof.high[1] - roof.low[1] > TORII.sweepMetres * 0.9);
  assert.ok(Math.abs(roof.high[2] + roof.low[2]) < 1e-9);
  assert.ok(roof.high[2] > TORII.footApart + 0.5, 'the roof reaches out past the pillars');
  assert.ok(TORII.leanInPerMetre > 0);
});

test('the torii lintel rests on its pillars with no gap', () => {
  const overPillar = TORII.sweepMetres * ((TORII.footApart - TORII.leanInPerMetre * TORII.pillarHeight) / TORII.roofHalf) ** TORII.sweepPower;
  const underside = TORII.lintelHeight + overPillar - 0.085;
  assert.ok(TORII.pillarHeight - 0.02 >= underside, `the lintel floats ${underside - TORII.pillarHeight} m above its pillars`);
});

test('a fence rail reaches the next post and a bench seats at knee height', () => {
  const rails = partsOf('fence').filter((part) => part.high[2] - part.low[2] > 1);
  assert.equal(rails.length, 2);
  assert.ok(rails.every((rail) => rail.high[2] - rail.low[2] >= GARDEN_OBJECT_LAYER.spacing));
  const seat = Math.max(...partsOf('bench').map((part) => part.high[1]));
  assert.ok(seat > 0.35 && seat < 0.6);
});

test('lamps light up as the sun sinks, and are fully lit before it is dark', () => {
  assert.ok(SOLIDS.fullGlowBelowSun < SOLIDS.glowsBelowSun);
  assert.ok(SOLIDS.glow[0] > SOLIDS.glow[1] && SOLIDS.glow[1] > SOLIDS.glow[2], 'the light is warm');
});

test('the lattice is fine enough to find the cells beside a path', () => {
  assert.ok(GARDEN_OBJECT_LAYER.spacing <= GARDENS.latticeMetres);
  assert.ok(GARDEN_OBJECTS.besidePathMetres <= GARDENS.latticeMetres);
});
