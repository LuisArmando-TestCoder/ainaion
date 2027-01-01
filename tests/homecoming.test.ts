/** @central How the little white giant goes back to its parent: it stands still while they sing, whatever its friend does, leaves with the great one when the song is over, and keeps behind that one all the way round the world. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { giantBone } from '../src/engine/life/giant/rig.ts';
import { createGiantPair, createMeetings, type GiantPair, HOMECOMING, parseGiant } from '../src/engine/life/index.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { DUET } from '../src/engine/music/index.ts';
import { giantRoute } from '../src/engine/physics/giants.ts';
import { createLittleGiant, type LittleGiant } from '../src/engine/physics/index.ts';
import { buildPlanet, PLANET, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';

const STEP = 1 / 30;
const WALKS = 1.3;
const GETS_USED = 30;
const STILL_AIR: Vec3 = [0, 0, 0];
const asset = parseGiant(readFileSync('assets/giant.bin'));
const planet = buildPlanet(WORLD_SEED);
const route = giantRoute(planet, [0, 1, 0]);
const sea = PLANET.radius + TERRAIN.seaLevel;
const ground = { under: (up: Vec3) => ({ radius: surfaceRadius(planet, up) }), sea };
const onGround = (at: Vec3): Vec3 => scale(normalize(at), ground.under(normalize(at)).radius);

function facingOf(pet: LittleGiant, at: Vec3): { readonly up: Vec3; readonly ahead: Vec3 } {
  const up = normalize(at);
  const [tail, chest] = [giantBone(asset, 'hips'), giantBone(asset, 'chest')].map((bone) => pet.placed().places[bone]!) as [Vec3, Vec3];
  const along = sub(chest, tail);
  return { up, ahead: normalize(sub(along, scale(up, dot(along, up)))) };
}

interface Family {
  readonly pet: LittleGiant;
  readonly pair: GiantPair;
  readonly step: () => { readonly secondsIn: number | null; readonly friend: Vec3 };
  readonly behindParent: () => number;
}

function familyMeets(): Family {
  const pair = createGiantPair(asset, { ...ground, waterRadius: sea }, route);
  const { at: place, heading } = pair.giants[0]!.trail(0);
  const aside = cross(heading, normalize(place));
  const start = onGround(add(place, add(scale(aside, 60), scale(heading, 40))));
  const pet = createLittleGiant(asset, () => ground, start);
  pet.waitAt(start, heading);
  pet.befriend();
  const meetings = createMeetings(DUET.seconds);
  let friend = onGround(add(start, scale(aside, 1.5)));
  let parent: number | null = null;
  const trail = () => pair.giants[parent!]!.trail(HOMECOMING.behindMetres);
  return {
    pet,
    pair,
    behindParent: () => distanceBetween(pet.at()!, trail().at),
    step: () => {
      const meeting = meetings.now();
      friend = onGround(add(friend, scale(aside, WALKS * STEP)));
      pet.step({ friend: { at: friend, heading: aside, speed: WALKS, head: friend, isOnFoot: true }, crossed: null, doors: null, isSeen: () => false, wind: STILL_AIR, song: meeting && { to: meeting.big, share: 1 }, parent: parent === null ? null : { ...trail(), head: pair.giants[parent]!.beak() }, metresAway: () => 2 }, STEP);
      pair.attend(meetings.step(pet.isFriend() ? pet.beak() : null, pair.giants.map((giant) => ({ middle: giant.middle(), beak: giant.beak() })), STEP)?.little ?? null);
      parent = meetings.sungWith() ?? parent;
      if (meetings.sungWith() !== null) pet.goHome();
      pair.step(STEP, () => STILL_AIR, []);
      return { secondsIn: meeting && meeting.secondsIn, friend };
    },
  };
}

test('while they sing the little one stands still too, though its friend walks away, and turns to its parent', () => {
  const { pet, pair, step } = familyMeets();
  let sang = 0;
  let friend: Vec3 = STILL_AIR;
  let wasAt = pet.at()!;
  while (!pet.isHome()) {
    const now = step();
    if (now.secondsIn !== null && now.secondsIn > 3) assert.ok(distanceBetween(wasAt, pet.at()!) < 1e-9, `it moved ${now.secondsIn.toFixed(1)} s into the song`);
    sang += now.secondsIn === null ? 0 : STEP;
    [wasAt, friend] = [pet.at()!, now.friend];
    assert.ok(sang < DUET.seconds + 1);
  }
  assert.ok(Math.abs(sang - DUET.seconds) < 0.2);
  assert.ok(distanceBetween(friend, wasAt) > 40, 'its friend did not walk away');
  const { up, ahead } = facingOf(pet, wasAt);
  const toParent = sub(pair.giants[0]!.middle(), wasAt);
  assert.ok(dot(ahead, normalize(sub(toParent, scale(up, dot(toParent, up))))) > 0.4, 'it did not turn to its parent');
  assert.equal(pet.isFriend(), false);
});

test('it goes home behind its parent, all the way round the world, and is never lost', () => {
  const { pet, pair, step, behindParent } = familyMeets();
  while (!pet.isHome()) step();
  const began = pair.giants[0]!.travelled();
  let home = 0;
  let [strays, steps] = [0, 0];
  while (pair.giants[0]!.travelled() - began < route.metres) {
    step();
    home += STEP;
    assert.equal(pet.presence(), 1, `it was lost after ${home.toFixed(0)} s`);
    if (home < GETS_USED) continue;
    const metres = behindParent();
    assert.ok(metres < 25, `it was ${metres.toFixed(1)} m from its place after ${home.toFixed(0)} s`);
    steps += 1;
    strays += metres > 6 ? 1 : 0;
  }
  assert.ok(strays / steps < 0.1, `it lagged ${((100 * strays) / steps).toFixed(0)} % of the way`);
});
