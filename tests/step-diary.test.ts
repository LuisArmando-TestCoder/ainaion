/** @central When a step takes far too long, the page can say afterwards what it was busy with. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStepDiary, STEP_DIARY } from '../src/engine/math/index.ts';

test('the slowest recent step is kept with what each part took and asked, each thing counted once', () => {
  let clock = 0;
  const diary = createStepDiary();
  const takes = (milliseconds: number, questions = 0): void => {
    clock += milliseconds;
    for (let asked = 0; asked < questions; asked++) diary.asks();
  };
  const stepOf = (hold: number): void => diary.step(() => clock, () => {
    takes(1);
    diary.part('moving', () => {
      takes(20, 5);
      diary.part('holds', () => takes(hold, 300));
    });
  });
  stepOf(10);
  assert.equal(diary.slowest(), null);
  stepOf(200);
  stepOf(100);
  const { milliseconds, questions, dearest } = diary.slowest()!;
  assert.deepEqual([milliseconds, questions], [221, 305]);
  assert.deepEqual(dearest, [{ part: 'holds', milliseconds: 200, questions: 300 }, { part: 'moving', milliseconds: 20, questions: 5 }, { part: 'rest', milliseconds: 1, questions: 0 }]);
  clock += STEP_DIARY.keepsFor;
  assert.equal(diary.slowest(), null);
});
