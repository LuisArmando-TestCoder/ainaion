import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = readFileSync('src/app/index.html', 'utf8');
const LAID_OVER_THE_WORLD = ['#farewell', '#boat, #glider, #portal, #seat', '#ways', '#lesson'];

for (const words of LAID_OVER_THE_WORLD) {
  test(`${words} can be read over white sand`, () => {
    const rule = page.split('\n').find((line) => line.trim().startsWith(`${words} {`));
    assert.match(rule ?? '', /text-shadow: var\(--legible\)/);
  });
}
