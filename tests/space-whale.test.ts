/** @central Space whales swim smoothly, stay between the clouds and the moon, never meet each other, and one is always up over home at the start. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { FIRST_HOME, MOON } from '../src/engine/world/sky.ts';
import { NEBULA, litSparks, sparkAt, NEBULA_STARS, TWILIGHT_SHINE, farthestFirst, packWhale, WHALE_FLOATS, whaleAt, WHALES } from '../src/engine/world/space-whale.ts';
import { WHALE_CHASE } from '../src/engine/world/whale-chase.ts';
import { parseWhale, SPINE_BONES, WHALE_VERTEX_BYTES } from '../src/engine/world/whale-rig.ts';
import { carriedBy, effortAt, heaveAt, packPushers, PUSHER_FLOATS, strokesOf, type SwumBone, swumBones, WHALE_SWIM } from '../src/engine/world/whale-swim.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const HIGHEST_CLOUD = PLANET.radius + 92;
const DAY = 1440;
const MODEL = parseWhale(readFileSync(new URL('../assets/whale.bin', import.meta.url)));
const VERTICES = MODEL.vertices.length / WHALE_VERTEX_BYTES;
const bytes = new DataView(MODEL.vertices.buffer, MODEL.vertices.byteOffset, MODEL.vertices.byteLength);
const restOf = (vertex: number): Vec3 => [0, 2, 4].map((offset) => bytes.getInt16(vertex * WHALE_VERTEX_BYTES + offset, true) / 32767) as unknown as Vec3;
const holdsOf = (vertex: number): readonly (readonly [bone: number, share: number])[] =>
  [0, 1, 2, 3].map((slot) => [bytes.getUint8(vertex * WHALE_VERTEX_BYTES + 16 + slot), bytes.getUint8(vertex * WHALE_VERTEX_BYTES + 20 + slot) / 255] as const).filter(([, share]) => share > 0);
const swumPlace = (swum: readonly SwumBone[], vertex: number): Vec3 => holdsOf(vertex).reduce<Vec3>((sum, [bone, share]) => add(sum, scale(carriedBy(swum[bone]!, MODEL.bones[bone]!, restOf(vertex)), share)), [0, 0, 0]);

test('whales stay above the clouds and below the moon, whole body included', () => {
  for (const whale of WHALES) {
    for (let seconds = 0; seconds < whale.lapSeconds; seconds += 5) {
      const altitude = length(whaleAt(whale, seconds).at);
      assert.ok(altitude - whale.lengthMetres * 0.25 > HIGHEST_CLOUD, `${altitude}`);
      assert.ok(altitude + whale.lengthMetres * 0.25 < MOON.orbitRadius - MOON.radius, `${altitude}`);
    }
  }
});

test('whales never meet', () => {
  for (let seconds = 0; seconds < DAY * 5; seconds += 4) {
    WHALES.forEach((whale, index) => WHALES.slice(index + 1).forEach((other) => {
      const apart = distanceBetween(whaleAt(whale, seconds).at, whaleAt(other, seconds).at);
      assert.ok(apart > (whale.lengthMetres + other.lengthMetres) * 0.25, `${apart.toFixed(0)} m apart at ${seconds} s`);
    }));
  }
});

test('a whale glides: slow, along its heading, with an upright frame that never snaps', () => {
  for (const whale of WHALES) {
    let last = whaleAt(whale, 0);
    for (let seconds = 0.25; seconds < whale.lapSeconds; seconds += 0.25) {
      const pose = whaleAt(whale, seconds);
      const travelled = sub(pose.at, last.at);
      assert.ok(length(travelled) < 3.2, `${length(travelled) * 4} m/s`);
      assert.ok(dot(normalize(travelled), pose.heading) > 0.99);
      assert.ok(Math.abs(dot(pose.heading, pose.back)) < 1e-9);
      assert.ok(dot(pose.back, last.back) > 0.9995 && dot(pose.back, normalize(pose.at)) > 0.8);
      last = pose;
    }
  }
});

test('a whale is over home when the world opens', () => {
  const highest = Math.max(...WHALES.map((whale) => dot(normalize(whaleAt(whale, 0).at), FIRST_HOME)));
  assert.ok(highest > 0.95);
});

test('one unbroken spine runs from the snout to the tail, and every limb grows from it', () => {
  const spine = MODEL.bones.slice(0, SPINE_BONES);
  spine.forEach((bone, index) => {
    assert.equal(bone.parent, index - 1);
    assert.ok(Math.abs(bone.at[0]) < 1e-9 && Math.abs(bone.at[1]) < 1e-9 && Math.abs(bone.at[2] - (0.5 - index / (SPINE_BONES - 1))) < 1e-4);
  });
  MODEL.bones.slice(SPINE_BONES).forEach((bone, index) => {
    const parent = MODEL.bones[bone.parent]!;
    assert.ok(bone.parent < SPINE_BONES + index && distanceBetween(bone.at, parent.at) < 0.2, bone.name);
  });
});

test('the head is held by the head end of the spine alone', () => {
  for (let vertex = 0; vertex < VERTICES; vertex++) {
    if (restOf(vertex)[2] > 0.36) assert.ok(holdsOf(vertex).every(([bone]) => bone <= 4));
  }
});

test('every vertex is fully held and every triangle is sound', () => {
  assert.ok(MODEL.indices.every((index) => index < VERTICES) && MODEL.indices.length / 3 < 30000);
  for (let vertex = 0; vertex < VERTICES; vertex++) assert.ok(Math.abs(holdsOf(vertex).reduce((sum, [, share]) => sum + share, 0) - 1) < 1e-6);
});

test('a swimming whale keeps its length and never snaps', () => {
  const whale = WHALES[0]!;
  let last = swumBones(whale, MODEL.bones, 0);
  for (let seconds = 0.1; seconds < 160; seconds += 0.1) {
    const swum = swumBones(whale, MODEL.bones, seconds);
    for (let bone = 1; bone < SPINE_BONES; bone++) assert.ok(Math.abs(distanceBetween(swum[bone]!.at, swum[bone - 1]!.at) - 1 / (SPINE_BONES - 1)) < 1e-6);
    swum.forEach((bone, index) => assert.ok(distanceBetween(bone.at, last[index]!.at) < 0.025, `${MODEL.bones[index]!.name} at ${seconds}`));
    last = swum;
  }
});

test('every fin and fluke stays joined to the body through the whole swim', () => {
  const rootOf = (bone: number): number => (bone < SPINE_BONES || MODEL.bones[bone]!.parent < SPINE_BONES ? bone : rootOf(MODEL.bones[bone]!.parent));
  const limbOf = Array.from({ length: VERTICES }, (_, vertex) => rootOf(Math.max(...holdsOf(vertex).map(([bone]) => bone))));
  const vertices = limbOf.map((_, vertex) => vertex);
  const body = vertices.filter((vertex) => limbOf[vertex]! < SPINE_BONES);
  const joints = [...new Set(limbOf)].filter((limb) => limb >= SPINE_BONES).map((limb) => {
    const own = vertices.filter((vertex) => limbOf[vertex] === limb);
    const pairs = own.map((vertex) => {
      const at = restOf(vertex);
      const closest = body.reduce((best, other) => {
        const place = restOf(other);
        const apart = (place[0] - at[0]) ** 2 + (place[1] - at[1]) ** 2 + (place[2] - at[2]) ** 2;
        return apart < best.apart ? { apart, other } : best;
      }, { apart: Infinity, other: 0 });
      return { vertex, other: closest.other, apart: Math.sqrt(closest.apart) };
    });
    return { name: MODEL.bones[limb]!.name, pairs: pairs.sort((a, b) => a.apart - b.apart).slice(0, 5) };
  });
  assert.equal(joints.length, 16);
  for (let seconds = 0; seconds < 90; seconds += 1.3) {
    const swum = swumBones(WHALES[0]!, MODEL.bones, seconds);
    for (const { name, pairs } of joints) {
      const gap = Math.min(...pairs.map(({ vertex, other }) => distanceBetween(swumPlace(swum, vertex), swumPlace(swum, other))));
      assert.ok(gap < 0.009, `${name} is ${gap.toFixed(4)} of a whale away from the body at ${seconds.toFixed(1)} s`);
    }
  }
});

test('every fin that grows on one side has its twin on the other', () => {
  const heldBy = (bone: number): number => Array.from({ length: VERTICES }, (_, vertex) => Number(holdsOf(vertex).some(([held]) => held === bone))).reduce((sum, one) => sum + one, 0);
  const sided = MODEL.bones.filter(({ name, limb }) => limb !== 'body' && /left|right/.test(name));
  assert.equal(sided.length, 18);
  for (const { name, middle } of sided) {
    const twin = MODEL.bones.findIndex((bone) => bone.name === name.replace(/left|right/, (side) => (side === 'left' ? 'right' : 'left')));
    assert.ok(twin >= 0 && MODEL.bones[twin]!.middle[0] * middle[0] < 0, `${name} has no twin`);
    assert.ok(heldBy(twin) > 20, `the twin of ${name} has no flesh`);
  }
  assert.ok(MODEL.bones.filter(({ middle }) => Math.abs(middle[0]) > 0.04).every(({ name }) => /left|right/.test(name)));
});

test('the two flukes are each other in a mirror', () => {
  const reach = [1, -1].map((side) => Math.max(...Array.from({ length: VERTICES }, (_, vertex) => (restOf(vertex)[2] < -0.46 ? restOf(vertex)[0] * side : 0))));
  assert.ok(Math.abs(reach[0]! - reach[1]!) < 2e-3 && reach[0]! > 0.1);
});

test('flukes beat up and down, widest at the tail and least at the shoulders, later than the body before them', () => {
  const swing = (behind: number): number => Math.max(...Array.from({ length: 200 }, (_, step) => heaveAt(behind, 0.2 + step / 200)));
  assert.ok(swing(1) > 0.09 && swing(1) < 0.13, `${swing(1)}`);
  assert.ok(swing(0.3) < swing(0) && swing(0.3) < 0.03 && swing(0) < 0.045);
  const top = (behind: number): number => Array.from({ length: 200 }, (_, step) => step / 200).reduce((best, at) => (heaveAt(behind, at) > heaveAt(behind, best) ? at : best), 0);
  assert.ok(((top(1) - top(0.8) + 1) % 1) < 0.3);
});

test('strokes come in runs with glides between them', () => {
  const efforts = Array.from({ length: 700 }, (_, step) => effortAt((step / 700) * WHALE_SWIM.strokesInRun));
  assert.ok(Math.max(...efforts) === 1 && Math.abs(Math.min(...efforts) - WHALE_SWIM.glideKeeps) < 1e-6);
  assert.ok(strokesOf(WHALES[1]!, 60) - strokesOf(WHALES[1]!, 0) > strokesOf(WHALES[0]!, 60) - strokesOf(WHALES[0]!, 0));
});

test('the tank of gas holds the whole swimming whale and its embedded stars', () => {
  const isInside = (point: ArrayLike<number>, room: number): boolean => [0, 1, 2].every((axis) => point[axis]! > NEBULA.least[axis]! + room && point[axis]! < NEBULA.most[axis]! - room);
  for (let seconds = 0; seconds < 200; seconds += 7) {
    const swum = swumBones(WHALES[1]!, MODEL.bones, seconds);
    for (let vertex = 0; vertex < VERTICES; vertex += 23) assert.ok(isInside(swumPlace(swum, vertex), 0));
  }
  assert.ok(NEBULA_STARS.every(({ at }) => isInside(at, 0.1)));
});

test('every bone pushes the gas at the pace it moves', () => {
  const pushers = new Float32Array(MODEL.bones.length * PUSHER_FLOATS);
  for (let seconds = 0; seconds < 60; seconds += 1.7) {
    packPushers(WHALES[0]!, MODEL.bones, seconds, pushers);
    assert.ok(pushers.every((value) => Number.isFinite(value)));
    MODEL.bones.forEach((bone, index) => assert.ok(length([4, 5, 6].map((slot) => pushers[index * PUSHER_FLOATS + slot]!) as unknown as Vec3) < 0.25, bone.name));
  }
});

test('whales are laid down farthest first, so nearer gas covers farther gas', () => {
  const packed = new Float32Array(WHALES.length * WHALE_FLOATS);
  const eye = whaleAt(WHALES[1]!, 40).at;
  farthestFirst(WHALES, 40, eye).forEach((index, slot) => packWhale(WHALES, index, 40, packed, slot));
  const away = WHALES.map((_, slot) => distanceBetween([packed[slot * WHALE_FLOATS]!, packed[slot * WHALE_FLOATS + 1]!, packed[slot * WHALE_FLOATS + 2]!], eye));
  assert.deepEqual(away, [...away].sort((a, b) => b - a));
});

test('the sparks of the nebula burn inside its box with room for their rays', () => {
  const room = TWILIGHT_SHINE.spikeLength * (1 + TWILIGHT_SHINE.dispersion);
  const born = Array.from({ length: 5000 }, (_, number) => sparkAt(number));
  assert.ok(born.every(({ at }) => at.every((value, axis) => value > NEBULA.least[axis]! + room && value < NEBULA.most[axis]! - room)));
  assert.ok(born.every(({ size, hue }) => size >= TWILIGHT_SHINE.smallest && size <= 1 && hue >= 0 && hue < 1));
});

test('a spark never jumps while it can be seen: it fades out, and comes back softly somewhere else', () => {
  let before = litSparks(0);
  let moves = 0;
  for (let seconds = 1 / 60; seconds < 40; seconds += 1 / 60) {
    const now = litSparks(seconds);
    now.forEach((spark, index) => {
      const was = before[index]!;
      assert.ok(Math.abs(spark.glow - was.glow) < 0.02, 'a spark flashed');
      if (distanceBetween(spark.at, was.at) === 0) return;
      moves += 1;
      assert.ok(spark.glow < 0.001 && was.glow < 0.001, 'a spark moved while it was lit');
      assert.ok(distanceBetween(spark.at, was.at) > 0.02, 'a spark came back in the same place');
    });
    before = now;
  }
  assert.ok(moves > TWILIGHT_SHINE.sparks * 3);
});

test('the nebula shines fully when whales meet the low sun, and rests at noon and deep in the night', () => {
  const [, awake] = TWILIGHT_SHINE.wakes;
  const [tires, asleep] = TWILIGHT_SHINE.sleeps;
  assert.ok(WHALE_CHASE.sunHeight > awake && WHALE_CHASE.sunHeight < tires);
  assert.ok(asleep < 1 && TWILIGHT_SHINE.wakes[0] > -1);
});
