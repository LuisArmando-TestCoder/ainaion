/** @central The survey of the lips of the great rift against the skin of the stone as it is worked out now, so the bridge is never built on land that has moved. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lipHeightAt, lipSpots } from '../src/engine/world/roots/rift-lip.ts';
import { LIPS, surveyLip } from './support/rift-lip-survey.ts';

LIPS.forEach((lip) => test(`the ${lip} lip of the rift lies where the survey says`, () => {
  const measured = surveyLip(lip);
  const moved = lipSpots(lip).flatMap((row, i) => row.filter(({ across, inward }, k) => Math.abs(lipHeightAt(across, inward) - measured[i]![k]! / 10) > 0.051));
  assert.equal(moved.length, 0, `${moved.length} spots have moved; take the survey again with node scripts/survey-rift-lips.mjs`);
}));
