import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audible, loudnessAt, SPATIAL } from '../src/app/audio/falloff.ts';
import { breathVoice } from '../src/app/audio/breath-voice.ts';
import { type Burst, burstsFor, FOOTSTEP_ON, grainsOf, groundHeard, SHORE, SOFT_STEP, splashesAround, WIND_OVER } from '../src/app/audio/voices.ts';
import { aeolianHertz, LONGEST_TRAVEL_SECONDS, SPEED_OF_SOUND, travelSeconds, WIND_VOICE, windRing, windVoice } from '../src/app/audio/wind-voice.ts';
import { WIND } from '../src/engine/world/wind-params.ts';
import { airflow, BREATH, CALM, lungFill, stepBreath, type BreathState } from '../src/engine/body/breath.ts';
import { FIGURE_BONES } from '../src/engine/body/figure-rig.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { boneDualQuaternions, skinVertex } from '../src/engine/body/skinning.ts';
import { footfallsBetween } from '../src/engine/life/footfalls.ts';
import { dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { GROUND_KINDS, type GroundKind } from '../src/engine/world/ground-kind.ts';
import { nearestWater, noiseAt, underWater, WATER_SEARCH, type Noise, type Waters } from '../src/engine/physics/noises.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const START: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const DRY_LAND: Waters = { ground: { under: () => ({ radius: SEA + 2 }) }, waterRadius: SEA };
const POND_EAST: Waters = { ground: { under: (direction) => ({ radius: SEA + (direction[0] * SEA > 10 ? -1 : 2) }) }, waterRadius: SEA };

function settled(exertion: number): BreathState {
  let breath = CALM;
  for (let t = 0; t < 30; t += STEP) breath = stepBreath(breath, exertion, 0, STEP);
  return breath;
}

test('breath strokes last as long as measured ones: about 1.9 s in at rest and 0.6 s flat out', () => {
  const rest = settled(0);
  const hard = settled(1);
  const strokes = (breath: BreathState): { inhale: number; exhale: number; pause: number } => {
    const cycle = 60 / breath.breathsPerMinute;
    return { inhale: cycle * breath.inhaleShare, exhale: cycle * (1 - breath.inhaleShare - breath.pauseShare), pause: cycle * breath.pauseShare };
  };
  assert.ok(Math.abs(strokes(rest).inhale - 1.9) < 0.25, `resting inhale ${strokes(rest).inhale.toFixed(2)} s`);
  assert.ok(strokes(rest).exhale + strokes(rest).pause > strokes(rest).inhale);
  assert.ok(strokes(rest).pause > 0.4);
  assert.ok(Math.abs(strokes(hard).inhale - 0.63) < 0.08, `hardest inhale ${strokes(hard).inhale.toFixed(2)} s`);
  assert.ok(strokes(hard).pause < 0.02);
  assert.equal(BREATH.restingRate, 14);
  assert.equal(BREATH.hardestRate, 47);
});

test('at rest there is a silent pause after breathing out, with the lungs staying empty', () => {
  const rest = settled(0);
  const pausing: BreathState = { ...rest, phase: 1 - rest.pauseShare / 2 };
  assert.ok(Math.abs(airflow(pausing)) < 1e-9);
  assert.ok(lungFill(pausing) < 1e-9);
});

test('breaths deepen before they quicken as effort rises', () => {
  const light = settled(0.3);
  const rest = settled(0);
  const hard = settled(1);
  const deepened = (light.depth - rest.depth) / (hard.depth - rest.depth);
  const quickened = (light.breathsPerMinute - rest.breathsPerMinute) / (hard.breathsPerMinute - rest.breathsPerMinute);
  assert.ok(deepened > quickened * 2, `depth rose ${(deepened * 100).toFixed(0)}%, rate ${(quickened * 100).toFixed(0)}%`);
});

test('the chest swells a few millimetres with each breath, in step with the lungs, whatever the sound is doing', () => {
  const simulation = createSimulation(DRY_LAND.ground, START, EAST);
  const sternum: Vec3 = [0, 1.25, 0.09];
  const influence = { bones: [FIGURE_BONES.indexOf('chest')], weights: [1] };
  let widest = 0;
  for (let t = 0; t < 12; t += STEP) {
    simulation.step({ forward: 1, turn: 0 }, STEP);
    const body = simulation.body();
    const still = skinVertex(boneDualQuaternions(body, 0, 0), influence, sternum);
    const breathing = skinVertex(boneDualQuaternions(body, 0, simulation.chestSwell()), influence, sternum);
    const pushed = dot(sub(breathing, still), frameOf(body, 'chest').forward);
    assert.ok(Math.abs(pushed - simulation.chestSwell()) < 1e-4);
    assert.ok(simulation.chestSwell() >= 0 && simulation.chestSwell() <= 0.02 * lungFill(simulation.breath()) + 1e-9);
    widest = Math.max(widest, pushed);
  }
  assert.ok(widest > 0.004 && widest < 0.02, `the chest swelled ${(widest * 1000).toFixed(1)} mm at most`);
});

test('a sound fades with distance, never grows, and is dropped once too faint to hear', () => {
  const metres = Array.from({ length: 80 }, (_, index) => index);
  metres.slice(1).forEach((distance, index) => assert.ok(loudnessAt(distance) <= loudnessAt(metres[index]!)));
  assert.equal(loudnessAt(0), 1);
  assert.equal(loudnessAt(SPATIAL.farthestMetres), 0);
  assert.ok(audible([3, 0, 0], [0, 0, 0], 0.5));
  assert.ok(!audible([60, 0, 0], [0, 0, 0], 0.2));
});

const noise = (kind: Noise['kind'], wet: boolean, strength = 0.6, ground: GroundKind = 'rock'): Noise => ({ kind, position: [0, 0, SEA], strength, wet, waterDepth: wet ? 0.3 : -1, own: true, ground });
const burstFor = (heard: Noise): Burst => burstsFor(heard)[0]!;

test('water insulates: once a foot is in it nothing of the ground is heard, not the step, nor the toes knocking on the bed', () => {
  (['footstep', 'knock', 'patter', 'stroke'] as const).forEach((kind) => {
    for (const depth of [SHORE.drownedDepth, 0.05, 0.4, 3]) assert.deepEqual(burstsFor({ ...noise(kind, true), waterDepth: depth }), [], `${kind} is heard ${depth} m deep`);
  });
  assert.ok(splashesAround({ ...noise('knock', true), own: false }) && !splashesAround(noise('knock', true)) && !splashesAround(noise('footstep', true)));
});

test('walking down to the sea, the dry step gives way to the wet one at the edge of the foam, with no jump and no gap', () => {
  const inland = burstsFor({ ...noise('footstep', false), waterDepth: -1 });
  const atTheFoam = burstsFor({ ...noise('footstep', false), waterDepth: -0.01 });
  assert.equal(inland.length, 1);
  assert.equal(atTheFoam.length, 1);
  assert.ok(atTheFoam[0]!.hertz > inland[0]!.hertz * 2 && atTheFoam[0]!.seconds > inland[0]!.seconds * 2);
  for (let depth = -0.3; depth < 0; depth += 0.005) {
    const heard = groundHeard(depth);
    assert.ok(Math.abs(heard.dry + heard.damp - 1) < 1e-9);
  }
  assert.ok(burstFor(noise('footstep', false, 1)).level > burstFor(noise('footstep', false, 0.1)).level);
  assert.ok(burstFor(noise('patter', false)).level < burstFor(noise('footstep', false)).level);
});

test('a noise knows whether it landed in water', () => {
  const inPond = scale(normalize([20, 0, SEA]), SEA);
  const onShore = scale(normalize([0, 0, SEA]), SEA + 2);
  assert.ok(underWater(inPond, POND_EAST));
  assert.ok(noiseAt('footstep', inPond, 0.5, true, POND_EAST).wet);
  assert.ok(!noiseAt('footstep', onShore, 0.5, true, POND_EAST).wet);
  assert.equal(noiseAt('knock', onShore, 9, true, POND_EAST).strength, 1);
});

test('the nearest water is found within reach, and nothing is reported on dry land', () => {
  const standing: Vec3 = [0, 0, SEA + 2];
  const found = nearestWater(standing, EAST, POND_EAST);
  assert.ok(found !== null && found[0] > 10 && found[0] < WATER_SEARCH.rings.at(-1)!);
  assert.equal(nearestWater(standing, EAST, DRY_LAND), null);
});

test('skinks make a footfall each time a leg lands, and only then', () => {
  const simulation = createSimulation(DRY_LAND.ground, START, EAST);
  let patters = 0;
  let landings = 0;
  let before = simulation.creatures();
  for (let t = 0; t < 20; t += STEP) {
    simulation.step({ forward: 1, turn: 0 }, STEP);
    const after = simulation.creatures();
    landings += footfallsBetween(before, after).length;
    patters += simulation.noises().filter((heard) => heard.kind === 'patter').length;
    assert.equal(footfallsBetween(after, after).length, 0);
    before = after;
  }
  assert.ok(patters > 10, `only ${patters} footfalls in 20 s`);
  assert.equal(patters, landings);
  assert.ok(simulation.noises().every((heard) => heard.kind !== 'patter' || !heard.own));
});

test('calm breathing stays quieter than a little being stepping ten metres away', () => {
  const HEARD_FROM = 10;
  const rest = settled(0);
  const phases = Array.from({ length: 200 }, (_, index) => index / 200);
  const loudestBreath = Math.max(...phases.map((phase) => breathVoice({ ...rest, phase }).loudness));
  const patter = burstFor({ kind: 'patter', position: START, strength: 0.35, wet: false, waterDepth: -1, own: false, ground: 'sand' });
  assert.ok(loudestBreath > 0);
  assert.ok(loudestBreath < patter.level * loudnessAt(HEARD_FROM), `${loudestBreath} against ${patter.level * loudnessAt(HEARD_FROM)}`);
});

test('every ground has its own footstep, and loose grounds crackle where rock only taps', () => {
  const voices = GROUND_KINDS.map((ground) => burstFor(noise('footstep', false, 0.6, ground)));
  const signatures = new Set(voices.map((voice) => `${voice.filter} ${voice.hertz} ${voice.seconds} ${voice.grains.count}`));
  assert.equal(signatures.size, GROUND_KINDS.length);
  (['sand', 'grass', 'gravel', 'snow'] as const).forEach((ground) => assert.ok(FOOTSTEP_ON[ground].grains.count > FOOTSTEP_ON.rock.grains.count));
  assert.ok(FOOTSTEP_ON.snow.grains.count >= Math.max(...GROUND_KINDS.map((ground) => FOOTSTEP_ON[ground].grains.count)));
  assert.ok(FOOTSTEP_ON.snow.seconds > FOOTSTEP_ON.rock.seconds);
  assert.ok(FOOTSTEP_ON.grass.hertz > FOOTSTEP_ON.sand.hertz && FOOTSTEP_ON.sand.hertz > FOOTSTEP_ON.snow.hertz);
});

const lowpassPower = (hertz: number, corner: number, sharpness: number): number => 1 / ((1 - (hertz / corner) ** 2) ** 2 + (hertz / corner / sharpness) ** 2);
const bandpassPower = (hertz: number, middle: number, sharpness: number): number => (hertz / middle / sharpness) ** 2 * lowpassPower(hertz, middle, sharpness);

function powerAt({ filter, hertz: tone, seconds, grains, soft }: Burst, hertz: number): number {
  const body = filter === 'lowpass' ? lowpassPower(hertz, tone, 1.1) : filter === 'bandpass' ? bandpassPower(hertz, tone, 0.8) : 1 - lowpassPower(hertz, tone, 1.1);
  const crackle = grains.count * grains.level ** 2 * (grains.seconds / seconds) * bandpassPower(hertz, grains.hertz * (1 + grains.spread), 3);
  const kept = soft ? lowpassPower(hertz, soft.hertz, 0.54) * lowpassPower(hertz, soft.hertz, 1.31) : 1;
  return (body + crackle) * kept;
}

function shareAbove(burst: Burst, hertz: number): number {
  const pitches = Array.from({ length: 1000 }, (_, index) => 20 * (index + 1));
  const powers = pitches.map((pitch) => powerAt(burst, pitch));
  const sum = (from: number): number => powers.reduce((total, power, index) => total + (pitches[index]! >= from ? power : 0), 0);
  return sum(hertz) / sum(0);
}

test('no step rattles like a snare: on every ground, wet or dry, almost nothing sounds above 2 kHz, and it swells instead of snapping', () => {
  const steps = [...GROUND_KINDS.map((ground) => ({ name: `a step on ${ground}`, heard: noise('footstep', false, 1, ground) })), { name: 'a step at the foam', heard: { ...noise('footstep', false, 1, 'sand'), waterDepth: -0.01 } }, { name: 'the patter of an animal', heard: noise('patter', false, 1) }];
  for (const { name, heard } of steps) {
    const burst = burstFor(heard);
    const highs = shareAbove(burst, 2000);
    assert.ok(highs < 0.03, `${(highs * 100).toFixed(1)}% of ${name} lies above 2 kHz`);
    assert.equal(burst.soft, SOFT_STEP);
  }
  assert.ok(SOFT_STEP.risesInSeconds >= 0.006);
  assert.ok(shareAbove({ ...burstFor(noise('footstep', false, 1, 'grass')), soft: undefined as never, hertz: 3000 }, 2000) > 0.5, 'the measure itself hears a bright step');
});

test('the crackle of a step falls inside the step, spread around its own pitch', () => {
  const burst = burstFor(noise('footstep', false, 0.8, 'snow'));
  const grains = grainsOf(burst, createRng(5));
  assert.equal(grains.length, burst.grains.count);
  grains.forEach((grain) => {
    assert.ok(grain.delay >= 0 && grain.delay <= burst.seconds);
    assert.ok(Math.abs(grain.hertz / burst.grains.hertz - 1) <= burst.grains.spread + 1e-9);
  });
  assert.deepEqual(grainsOf(burstFor(noise('knock', false)), createRng(5)), []);
});

test('a step into water sounds like water whatever the bed is made of', () => {
  const wet = GROUND_KINDS.map((ground) => burstFor(noise('footstep', true, 0.6, ground)));
  wet.forEach((voice) => assert.deepEqual(voice, wet[0]));
});

test('each ground has its own wind, always quieter than a footstep there', () => {
  const winds = new Set(GROUND_KINDS.map((ground) => `${WIND_OVER[ground].hertz} ${WIND_OVER[ground].sharpness}`));
  assert.equal(winds.size, GROUND_KINDS.length);
  GROUND_KINDS.forEach((ground) => assert.ok(WIND_OVER[ground].level < 0.25 * FOOTSTEP_ON[ground].level));
  assert.ok(WIND_OVER.snow.hertz < WIND_OVER.sand.hertz && WIND_OVER.sand.hertz < WIND_OVER.grass.hertz);
});

test('sound takes a second to cross 343 metres', () => {
  assert.equal(travelSeconds([0, 0, 0], [SPEED_OF_SOUND, 0, 0]), 1);
  assert.ok(Math.abs(travelSeconds([0, 420, 0], [14, 420, 0]) - 0.0408) < 1e-3);
});

test('a sound from the far side of the planet still fits the longest delay', () => {
  const peak = PLANET.radius * 1.15;
  assert.ok(travelSeconds([0, peak, 0], [0, -peak, 0]) < LONGEST_TRAVEL_SECONDS);
  assert.equal(travelSeconds([0, peak * 9, 0], [0, 0, 0]), LONGEST_TRAVEL_SECONDS);
});

test('stronger wind is louder, lower-rumbling ears give way to a whistle only in a gale', () => {
  GROUND_KINDS.forEach((ground) => {
    const breeze = windVoice(WIND.breeze, ground);
    const gale = windVoice(WIND.gale, ground);
    assert.equal(breeze.whistleLevel, 0);
    assert.ok(gale.whistleLevel > 0.02);
    assert.ok(gale.hissLevel > breeze.hissLevel * 3 && gale.hissLevel <= WIND_OVER[ground].level * WIND_VOICE.loudestHiss);
    assert.ok(gale.rumbleLevel > breeze.rumbleLevel * 5 && gale.rumbleLevel <= WIND_VOICE.loudestRumble);
    assert.ok(gale.hissHertz > breeze.hissHertz && gale.rumbleHertz > breeze.rumbleHertz);
    assert.ok(gale.hissLevel < 0.16 && gale.rumbleLevel < 0.16, 'even a gale stays gentle');
    assert.equal(windVoice(WIND.gale * 2, ground).hissLevel, gale.hissLevel, 'a stronger gust than a gale is no louder');
    assert.ok(windVoice(1, ground).hissLevel < breeze.hissLevel / 5, 'wind eases in');
    assert.equal(windVoice(0, ground).hissLevel, 0);
  });
});

test('the whistle follows the vortex-shedding pitch of thin stems', () => {
  assert.ok(Math.abs(aeolianHertz(10) - (0.2 * 10) / WIND_VOICE.stemMetres) < 1e-9);
  assert.ok(aeolianHertz(WIND.gale) > 400 && aeolianHertz(WIND.gale) < 2000);
});

test('rustling is heard from a ring of places around the being, all inside the simulated wind', () => {
  const centre: Vec3 = [0, PLANET.radius, 0];
  const ring = windRing(centre, [0, 0, 1]);
  assert.equal(ring.length, WIND_VOICE.ringSources);
  ring.forEach((spot) => {
    assert.ok(Math.abs(Math.hypot(spot[0] - centre[0], spot[1] - centre[1], spot[2] - centre[2]) - WIND_VOICE.ringMetres) < 1e-6);
    assert.ok(WIND_VOICE.ringMetres < (WIND.cells * WIND.cellMetres) / 2 - WIND.cellMetres * 4);
    assert.ok(travelSeconds(spot, centre) > 0.03);
  });
  const sides = ring.map((spot) => Math.sign(spot[0]));
  assert.ok(sides.includes(1) && sides.includes(-1), 'sources must surround the listener');
});
