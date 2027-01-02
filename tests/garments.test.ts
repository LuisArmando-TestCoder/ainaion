/** @central What people wear over their bodies: every garment goes on and off alone, and an outfit crosses the line as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWornBody, dressedBeing } from '../src/app/worn-body.ts';
import { lensOf } from '../src/app/portal-views.ts';
import { BODIES, GARMENTS, outfitBits, outfitIn, outfitWith, UNDRESSED } from '../src/engine/body/index.ts';
import { createGarmentsPass } from '../src/engine/gpu/garments-pass.ts';
import type { DressedCopy, FrameView } from '../src/engine/gpu/view.ts';

test('a garment goes on and off without touching another, and every outfit crosses the line as it was', () => {
  const both = GARMENTS.reduce((outfit, garment) => outfitWith(outfit, garment, true), UNDRESSED);
  assert.deepEqual([...both], [...GARMENTS]);
  for (const garment of GARMENTS) {
    const without = outfitWith(both, garment, false);
    assert.ok(!without.has(garment) && without.size === GARMENTS.length - 1);
    assert.deepEqual(outfitIn(outfitBits(without)), without);
  }
  assert.equal(both.size, GARMENTS.length);
});

test('a garment this page does not know is left out, and nonsense is no garment', () => {
  const unknown = 1 << GARMENTS.length;
  assert.deepEqual([...outfitIn(unknown | 1)], [GARMENTS[0]]);
  assert.equal(outfitIn(-2_000_000_000).size, 0);
});

test('a garment is drawn only for whom it covers, and nobody undressed or out of the picture is drawn', () => {
  const worn = createWornBody();
  const bones = new Float32Array();
  assert.deepEqual(dressedBeing(worn, BODIES.female.rest, bones), []);
  worn.put('poncho', true);
  const lens = { ...lensOf({ eye: [0, 1, -4], target: [0, 1, 0], up: [0, 1, 0], fieldOfView: 1 }, 1), camera: [0, 1, -4] } as const;
  const own = dressedBeing(worn, BODIES.female.rest, bones);
  const told: string[] = [];
  const garments = createGarmentsPass({ poncho: { upload: (copies: readonly DressedCopy[]) => told.push(`upload ${copies.length}`), draw: (_, seen) => told.push(`draw ${seen.join()}`) } });
  const pass = {} as GPURenderPassEncoder;
  const inView = (dressed: readonly DressedCopy[]): void => garments.upload({ dressed } as FrameView);
  inView(own);
  garments.draw(pass, 'own', lens);
  garments.draw(pass, 'others', lens);
  garments.draw(pass, 'own', { ...lensOf({ eye: [0, 1, -4], target: [0, 1, -8], up: [0, 1, 0], fieldOfView: 1 }, 1), camera: lens.camera });
  worn.put('poncho', false);
  inView(dressedBeing(worn, BODIES.female.rest, bones));
  garments.draw(pass, 'own', lens);
  assert.deepEqual(told, ['upload 1', 'draw 0']);
});
