import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roarLevel, roarPitch } from '../src/app/audio/waterfall-voice.ts';
import { collisionsIn, problemsOf } from '../src/engine/world/placement-rules.ts';
import { airLight, bankOf, COAST_RULES, daysUntilMist, frontierAt, hourShares, isAboveMist, landingOf, MEADOW_RULES, MIST_WANTED, mistOn, oneBiome, toSegment, tubePoint, type Waterfall, watersideAt } from '../src/engine/world/woodland/index.ts';
import { COAST_FRONTIER, planCoast } from '../preview/woodland/coast-land.ts';

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const warmth = ({ sun, skyLow }: ReturnType<typeof airLight>): number => (sun[0] + skyLow[0]) / (sun[2] + skyLow[2]);
const FALL: Waterfall = { lip: [0, 30, 0], outward: [1, 0], half: 6, drop: 30, pushes: 2.4, thick: 0.4 };

test('mist comes and goes in spells of a few days and never jumps', () => {
  const days = Array.from({ length: 40000 }, (_, step) => mistOn(step / 20, 5));
  const isMisty = days.map((mist) => mist > 0.5);
  const turns = isMisty.filter((misty, index) => index > 0 && misty !== isMisty[index - 1]).length;
  const share = mean(isMisty.map(Number));
  assert.ok(share > 0.25 && share < 0.6, `misty ${share.toFixed(2)} of the time`);
  const spell = 2000 / turns;
  assert.ok(spell > 1.5 && spell < 9, `a spell lasts ${spell.toFixed(1)} days`);
  assert.ok(days.every((mist, index) => index === 0 || Math.abs(mist - days[index - 1]!) < 0.15));
  assert.ok(days.some((mist) => mist > 0.3 && mist < 0.7), 'half-misted days exist');
});

test('mist turns a low sun warmer and a night bluer, by degrees', () => {
  const at = (sunHeight: number) => [0, 0.25, 0.5, 0.75, 1].map((mist) => airLight(sunHeight, mist));
  const low = at(0.1).map(warmth);
  assert.ok(low.every((value, index) => index === 0 || value > low[index - 1]!), 'warmer with every step of mist');
  const blue = at(-0.5).map(({ skyLow }) => skyLow[2] - skyLow[0]);
  assert.ok(blue.every((value, index) => index === 0 || value > blue[index - 1]!), 'bluer with every step of mist');
  for (let height = -1; height <= 1; height += 0.01) assert.ok(Math.abs(Object.values(hourShares(height)).reduce((sum, value) => sum + value, 0) - 1) < 1e-9);
});

test('whoever climbs leaves the mist, and leaves a clear evening sooner', () => {
  assert.ok(!isAboveMist(20, 1) && isAboveMist(70, 1) && isAboveMist(40, 0));
  assert.ok(bankOf(0).top < bankOf(0.5).top && bankOf(0.5).top < bankOf(1).top);
});

test('at the frontier trees thin and shrink from the forest outward while the neighbour fills in', () => {
  const across = Array.from({ length: 25 }, (_, step) => 120 - step * 10).map((inside) => {
    const many = Array.from({ length: 400 }, (_, index) => frontierAt(inside, index * 17.3, index * 9.1, 3));
    return { forest: mean(many.map(({ forest }) => forest)), neighbour: mean(many.map(({ neighbour }) => neighbour)), size: mean(many.map(({ size }) => size)) };
  });
  across.slice(1).forEach((here, index) => {
    const deeper = across[index]!;
    assert.ok(here.forest <= deeper.forest + 1e-9 && here.size <= deeper.size + 1e-9 && here.neighbour >= deeper.neighbour - 1e-9);
    assert.ok(deeper.forest - here.forest < 0.4, 'no line can be seen');
  });
  assert.ok(across[0]!.forest > 0.99 && across.at(-1)!.forest < 0.001);
});

test('two biomes that disagree about one kind cannot be sown together', () => {
  assert.throws(() => oneBiome(COAST_RULES, { borders: [], elements: { conifer: { ...COAST_RULES.elements.conifer! } } }), /conifer/);
});

test('nothing on the misty coast collides, neither in the forest nor across its frontier', () => {
  const rules = oneBiome(COAST_RULES, MEADOW_RULES);
  assert.deepEqual(problemsOf({ rules }), []);
  const placed = planCoast();
  assert.deepEqual(collisionsIn(rules, placed), []);
  assert.deepEqual([...new Set(placed.map(({ kind }) => kind))].sort(), Object.keys(rules.elements).sort());
  const { insideAt } = COAST_FRONTIER;
  assert.ok(placed.filter(({ kind }) => kind === 'bloom' || kind === 'boulder').every(({ spot: [x, , z] }) => insideAt(x, z) < 60), 'the meadow stays outside the forest');
});

test('a fall leaves its lip, gains speed, and lands on its landing line', () => {
  const middle = (share: number) => mean([0, 0.25, 0.5, 0.75].map((around) => tubePoint(FALL, share, around)[0]));
  assert.ok(Math.abs(middle(0)) < 1e-9 && middle(1) > middle(0.5) && middle(0.5) > 0);
  const [x, y, z] = tubePoint(FALL, 1, 0.25);
  assert.ok(Math.abs(y) < 1e-9 && toSegment(landingOf(FALL), x, z) < 2);
  const width = (share: number): number => Math.abs(tubePoint(FALL, share, 0)[2] - tubePoint(FALL, share, 0.5)[2]);
  assert.ok(width(1) < width(0) && width(1) > FALL.half * 1.6, 'wide and thin, almost a line');
});

test('water gives way to land in order: stones, moss, ferns, trees, and spray carries the bands further', () => {
  const peak = (part: 'stones' | 'moss' | 'ferns', toLanding: number): number => Array.from({ length: 300 }, (_, step) => step / 10).reduce((best, at) => (watersideAt(at, toLanding)[part] > watersideAt(best, toLanding)[part] ? at : best), 0);
  assert.ok(peak('stones', 99) < peak('moss', 99) && peak('moss', 99) < peak('ferns', 99));
  assert.ok(peak('ferns', 0) > peak('ferns', 99));
  assert.ok(watersideAt(2, 99).trees === 0 && watersideAt(12, 99).trees === 1);
});

test('a higher and wider fall roars louder and deeper', () => {
  const [small, great] = [{ half: 1, drop: 4 }, { half: 9, drop: 60 }];
  assert.ok(roarLevel(small) < roarLevel(great) && roarPitch(small) > roarPitch(great));
});

test('whoever wants the mist waits whole days for it, and not at all when it lies already', () => {
  for (const seed of [5, 20260717]) {
    for (let day = 0; day < 60; day += 0.7) {
      const days = daysUntilMist(day, seed);
      assert.ok(Number.isInteger(days) && mistOn(day + days, seed) >= MIST_WANTED.least, `no mist from day ${day} on`);
      for (let earlier = 0; earlier < days; earlier++) assert.ok(mistOn(day + earlier, seed) < MIST_WANTED.least);
    }
  }
});
