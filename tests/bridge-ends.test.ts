/** @central Both ends of the great bridge against the drawn land under them: along the whole width of the floor nothing of the lawn stands above it and no gap opens below it, the way down is one that feet can walk, and no stone of the bridge hangs in the air. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP_UP } from '../src/engine/physics/walker.ts';
import { approachLong, columnsOf, deckAt, landUnder, MASONRY, masonryPlan, type Prism } from '../src/engine/world/bridges/index.ts';
import { greatBridgeIn } from '../src/engine/world/planets/voluna-ways.ts';
import { RIFT_FRAME } from '../src/engine/world/roots/salar.ts';

const PACE = 0.25;
const STAIR = 0.3;
const UNDER_THE_GATE = 11;
const bridge = greatBridgeIn(RIFT_FRAME);
const { parts } = masonryPlan(bridge);
const columns = columnsOf(parts);
const { half } = bridge.level;
const brink = bridge.long / 2;

const SLIT = 0.1;
const gapUnder = (front: number, side: number, land: number, floor: number): number => columns.spansAt(front, side).filter(({ low }) => low < floor)
  .reduce(({ reached, widest }, { low, top }) => ({ reached: Math.max(reached, top), widest: Math.max(widest, low - reached) }), { reached: land, widest: 0 }).widest;

const floorAt = (front: number, side: number, near: number) => columns.spansAt(front, side).findLast(({ low }) => low < near + STEP_UP);

const ENDS = [['west', -1], ['east', 1]] as const;

ENDS.forEach(([name, end]) => {
  const long = approachLong(bridge, end);
  const metres = Array.from({ length: Math.floor((UNDER_THE_GATE + long) / PACE) }, (_, index) => (index + 0.5) * PACE - UNDER_THE_GATE);
  const widthAt = (out: number): number => (out < 3 ? half : Math.max(2, half - 0.3 * (out - 2)));

  test(`the floor at the ${name} end lies on the land along both its edges and its middle`, () => {
    const faults = metres.flatMap((out) => [-1, -0.5, 0, 0.5, 1].flatMap((share) => {
      const [front, side] = [end * (brink + out), share * (widthAt(out) - 0.15)];
      const land = landUnder(bridge, front, side);
      const floor = floorAt(front, side, deckAt(bridge, end * brink) + 0.6);
      if (!floor) return [`no floor ${out} m out at side ${side}`];
      return [
        ...(floor.top < land ? [`the lawn stands ${(land - floor.top).toFixed(2)} m over the floor ${out} m out at side ${side}`] : []),
        ...(gapUnder(front, side, land - 0.3, floor.top) > SLIT ? [`a gap of ${gapUnder(front, side, land, floor.top).toFixed(2)} m under the floor ${out} m out at side ${side}`] : []),
      ];
    }));
    assert.deepEqual(faults, []);
  });

  test(`feet walk out of the ${name} gate onto the lawn without a leap`, () => {
    const tops = metres.map((out) => floorAt(end * (brink + out), 0, deckAt(bridge, end * brink) + 0.6)!.top);
    const steps = tops.slice(1).map((top, index) => Math.abs(top - tops[index]!));
    assert.ok(Math.max(...steps) < STAIR, `a step of ${Math.max(...steps).toFixed(2)} m`);
    const front = end * (brink + long + 0.1);
    const last = [-1.5, 0, 1.5].map((side) => tops.at(-1)! - landUnder(bridge, front, side));
    assert.ok(last.every((step) => step > -0.1 && step < STEP_UP), `the last tread stands ${last.map((step) => step.toFixed(2)).join(', ')} m over the lawn`);
  });

  test(`no stone hangs in the air at the ${name} end`, () => {
    const ways = MASONRY.fortress.curtain.long + 24;
    const isHere = ({ at: [front] }: Prism): boolean => end * front > brink - 26 && end * front < brink + ways;
    const bearing = parts.filter((part): part is Prism => part.shape === 'prism' && !part.isSoft && !part.showsUnder && isHere(part));
    const hanging = bearing.filter(({ at: [front, low, side] }) => {
      const underneath = columns.spansAt(front, side).some((span) => span.low < low - 0.05 && span.top > low - 0.05);
      return !underneath && low > landUnder(bridge, front, side) - 0.1;
    });
    assert.deepEqual(hanging.map(({ at, stone }) => `${stone} at ${at.map((metre) => metre.toFixed(1)).join(', ')}`), []);
  });
});
