/** @central What a hard landing does to the ground is the ground itself answering: the dust has the hue of the ground it came from, down to the numbers the picture is drawn from, and a hard enough shock cracks it once. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { landingDust } from '../src/app/landing-dust.ts';
import { packPuffs, plumeFloats } from '../src/engine/gpu/plume-pass.ts';
import { PLUME_LOOK } from '../src/engine/gpu/shaders/plume.wgsl.ts';
import { landingPuffs } from '../src/engine/life/plumes.ts';
import { CRACKS, cracksOf } from '../src/engine/physics/ground-cracks.ts';
import { createSandFeed } from '../src/engine/physics/sand-feed.ts';
import { CRACKS_PER_FRAME } from '../src/engine/world/sand-params.ts';
import { distanceBetween, dot, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { groundColour } from '../src/engine/world/ground-colours.ts';
import { GROUND_KINDS, groundKindOf, groundMixOf, PURE, type GroundKind, type GroundMix } from '../src/engine/world/ground-kind.ts';

const AT: Vec3 = [0, 900, 0];
const COLOUR_AT = 12;

function drawnDust(ground: GroundMix, earth?: Vec3): Vec3 {
  const floats = plumeFloats();
  assert.ok(packPuffs(landingDust([{ at: AT, since: 0, shock: 1, ground }], 0.3, earth), [0, 905, 0], floats) > 0);
  return [floats[COLOUR_AT]!, floats[COLOUR_AT + 1]!, floats[COLOUR_AT + 2]!];
}

for (const ground of GROUND_KINDS) {
  test(`the dust over ${ground} has the hue of ${ground}`, () => {
    assert.ok(distanceBetween(normalize(drawnDust(PURE[ground])), normalize(groundColour(ground))) < 1e-6);
  });
}

const brightnessOf = (colour: Vec3): number => dot(colour, [0.2126, 0.7152, 0.0722]);
const DARK_EARTH: Vec3 = [0.06, 0.04, 0.03];
const PALE_EARTH: Vec3 = [0.6, 0.62, 0.7];

test('no ground throws up dust much darker than itself, whatever earth its planet has', () => {
  [undefined, DARK_EARTH, PALE_EARTH].forEach((earth) => GROUND_KINDS.forEach((kind) => assert.ok(brightnessOf(drawnDust(PURE[kind], earth)) > 0.7 * brightnessOf(groundColour(kind, earth)), kind)));
});

test('dust hands some of its light on inside itself, as soot does not, so its far side is no grey smoke', () => {
  assert.ok(PLUME_LOOK.scatters.dust >= 0.1 && PLUME_LOOK.scatters.smoke === 0);
});

test('the dust over snow is cold', () => {
  const [red, , blue] = drawnDust(PURE.snow);
  assert.ok(blue > red);
});

test('where snow lies between stones the dust is as bright as that of snow, whichever of the two has the larger share', () => {
  const dusts = [0.499, 0.501].map((snow) => drawnDust(groundMixOf({ rock: 1 - snow, snow, meadow: 0, sand: 0, dry: 0, scree: 1, straw: 0 })));
  assert.equal(groundKindOf({ rock: 0.501, snow: 0.499, meadow: 0, sand: 0, dry: 0, scree: 1, straw: 0 }), 'gravel');
  assert.ok(distanceBetween(dusts[0]!, dusts[1]!) < 0.005);
  dusts.forEach((dust) => assert.ok(brightnessOf(dust) > 0.95 * brightnessOf(drawnDust(PURE.snow))));
});

test('the dust over grass is the earth of its planet', () => {
  const earth: Vec3 = [0.2, 0.3, 0.9];
  assert.ok(distanceBetween(normalize(drawnDust(PURE.grass, earth)), normalize(earth)) < 1e-6);
});

test('what strikes water throws up steam and no dust', () => {
  assert.ok(landingPuffs(AT, 0, () => null, 0.3).every(({ kind }) => kind === 'steam'));
});

const cracksAt = (shock: number, ground: GroundKind = 'rock') => cracksOf({ at: AT, since: 1, shock, ground: PURE[ground] });

test('only a hard landing cracks the ground, a harder one cracks it farther and deeper, and wood never cracks', () => {
  const reach = (shock: number): number => Math.max(...cracksAt(shock).map(({ end }) => distanceBetween(AT, end)));
  const depth = (shock: number): number => Math.max(...cracksAt(shock).map(({ startDepth }) => startDepth));
  assert.equal(cracksAt(CRACKS.fromShock - 0.01).length, 0);
  assert.ok(reach(CRACKS.fullShock) > reach(CRACKS.fromShock) && depth(CRACKS.fullShock) > depth(CRACKS.fromShock));
  assert.equal(cracksAt(1, 'wood').length, 0);
  assert.equal(CRACKS.rays * CRACKS.pieces, CRACKS_PER_FRAME);
});

test('a landing cracks the ground once, however often the picture is drawn while it is remembered', () => {
  const feed = createSandFeed();
  const wader = { position: AT, slide: 0, swim: 0, wading: 0, feet: [], touchdowns: [{ at: AT, since: 1, shock: 1, ground: PURE.rock }] };
  const furrows = [1, 1.1, 1.2].map((seconds) => feed.next(wader, [], 0, seconds).furrows.length);
  assert.deepEqual(furrows, [CRACKS_PER_FRAME, 0, 0]);
});
