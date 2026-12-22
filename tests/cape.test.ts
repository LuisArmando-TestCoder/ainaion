import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REST_POSE, type BodyPose, type Joint } from '../src/engine/body/anatomy.ts';
import { acrossOf, CAPE, CAPE_INDEX_COUNT, CAPE_POINTS, CAPE_VERTEX_FLOATS, CAPE_VERTICES, capeIndices, capePoint, capePointOfVertex, packCape } from '../src/engine/body/cape-cloth.ts';
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { BODY_CAPSULES, CLOTH, collarPoint, createCape, pushedOut, UNDER_THE_SKIRT, waistPlane, type Cape } from '../src/engine/physics/cape.ts';
import { armsClearOfCoat } from '../src/engine/physics/coat-room.ts';
import { FLAT, SPHERE_RADIUS } from './support/terrains.ts';
import { readFileSync } from 'node:fs';
import { FIGURE_VERTEX_BYTES, parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { FIGURE_REST } from '../src/engine/body/figure-rig.ts';
import { boneDualQuaternions, skinVertex } from '../src/engine/body/skinning.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { PACES } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const FEET: Vec3 = [0, SPHERE_RADIUS, 0];
const CALM: Vec3 = [0, 0, 0];

function standingAt(offset: Vec3): BodyPose {
  return armsClearOfCoat(Object.fromEntries(Object.entries(REST_POSE).map(([joint, point]) => [joint, add(add(point, FEET), offset)])) as BodyPose);
}

const pose = standingAt([0, 0, 0]);
const pointOf = (cape: Cape, column: number, row: number): Vec3 => {
  const at = capePoint(column, row) * 3;
  const field = cape.positions();
  return [field[at]!, field[at + 1]!, field[at + 2]!];
};

function worn(wind: Vec3, seconds: number, body: (elapsed: number) => BodyPose = () => pose): Cape {
  const cape = createCape(body(0));
  for (let elapsed = 0; elapsed < seconds; elapsed += STEP) cape.step(body(elapsed), { wind, floor: SPHERE_RADIUS }, STEP);
  return cape;
}

function distanceToBody(point: Vec3): number {
  return Math.min(
    ...UNDER_THE_SKIRT.map((capsule) => {
      const from = pose[capsule.from as Joint];
      const along = sub(pose[capsule.to as Joint], from);
      const span = dot(along, along);
      const share = span < 1e-9 ? 0 : Math.min(1, Math.max(0, dot(sub(point, from), along) / span));
      return length(sub(point, add(from, scale(along, share)))) - capsule.radius;
    }),
  );
}

const hemMiddle = (cape: Cape): Vec3 => pointOf(cape, Math.floor(CAPE.columns / 2), CAPE.rows - 1);

const hemPoints = (cape: Cape): Vec3[] => Array.from({ length: CAPE.columns }, (_, column) => pointOf(cape, column, CAPE.rows - 1));
const meanOf = (points: readonly Vec3[]): Vec3 => scale(points.reduce((sum, point) => add(sum, point), [0, 0, 0] as Vec3), 1 / points.length);

test('in still air the coat skirt hangs from the waist all the way around the body', () => {
  const cape = worn(CALM, 4);
  const frame = frameOf(pose, 'pelvis');
  const sides = new Set<string>();
  hemPoints(cape).forEach((hem, column) => {
    const waist = pointOf(cape, column, 0);
    assert.ok(length(sub(waist, collarPoint(pose, acrossOf(column)))) < 1e-3, 'the top row is sewn to the waist');
    assert.ok(waist[1] - hem[1] > CAPE.length * 0.8, `column ${column} hangs ${waist[1] - hem[1]} m`);
    const [across, , ahead] = [dot(sub(hem, pose.pelvis), frame.right), 0, dot(sub(hem, pose.pelvis), frame.forward)];
    assert.ok(Math.hypot(across, ahead) > 0.12, `column ${column} hem is only ${Math.hypot(across, ahead)} m from the spine`);
    sides.add(Math.abs(across) > Math.abs(ahead) ? (across > 0 ? 'right' : 'left') : ahead > 0 ? 'front' : 'back');
  });
  assert.deepEqual([...sides].sort(), ['back', 'front', 'left', 'right']);
});

test('the cloth never passes through the body and never stretches far', () => {
  const frame = frameOf(pose, 'chest');
  for (const wind of [CALM, scale(frame.forward, -17), scale(frame.forward, 17), scale(frame.right, 12)]) {
    const cape = worn(wind, 4);
    for (let row = 1; row < CAPE.rows; row++) {
      for (let column = 0; column < CAPE.columns; column++) {
        assert.ok(distanceToBody(pointOf(cape, column, row)) > -0.004, `row ${row} column ${column} is ${distanceToBody(pointOf(cape, column, row))} m inside`);
      }
    }
    for (let column = 0; column < CAPE.columns; column++) {
      let run = 0;
      for (let row = 1; row < CAPE.rows; row++) run += length(sub(pointOf(cape, column, row), pointOf(cape, column, row - 1)));
      assert.ok(run < CAPE.length * 1.25 && run > CAPE.length * 0.8, `column ${column} is ${run} m long`);
    }
    assert.ok(cape.positions().every(Number.isFinite));
  }
});

test('wind carries the hem downwind, and a gale carries it further than a breeze', () => {
  const frame = frameOf(pose, 'pelvis');
  const drift = (speed: number): number => dot(sub(meanOf(hemPoints(worn(scale(frame.forward, -speed), 5))), pose.pelvis), scale(frame.forward, -1));
  assert.ok(drift(4) > drift(0), `breeze ${drift(4)}, calm ${drift(0)}`);
  assert.ok(drift(17) > drift(4) + 0.03, `gale ${drift(17)}, breeze ${drift(4)}`);
});

test('running makes its own wind: the skirt trails behind the runner', () => {
  const frame = frameOf(pose, 'pelvis');
  const run = worn(CALM, 4, (elapsed) => standingAt(scale(frame.forward, 7 * elapsed)));
  const body = standingAt(scale(frame.forward, 7 * 4));
  const still = dot(sub(meanOf(hemPoints(worn(CALM, 4))), pose.pelvis), frame.forward);
  assert.ok(dot(sub(meanOf(hemPoints(run)), body.pelvis), frame.forward) < still - 0.05);
});

test('the cape lands on the ground and stays above it', () => {
  const low = Object.fromEntries(Object.entries(pose).map(([joint, point]) => [joint, add(point, [0, -0.9, 0])])) as BodyPose;
  const cape = createCape(low);
  for (let step = 0; step < 240; step++) cape.step(low, { wind: CALM, floor: SPHERE_RADIUS }, STEP);
  for (let index = CAPE.columns; index < CAPE_POINTS; index++) {
    const at = cape.positions().subarray(index * 3, index * 3 + 3);
    assert.ok(Math.hypot(at[0]!, at[1]!, at[2]!) >= SPHERE_RADIUS + 0.019);
  }
});

test('a body that jumps across the world takes its cape along', () => {
  const cape = worn(CALM, 1);
  const far = standingAt([400, 0, 0]);
  cape.step(far, { wind: CALM, floor: 0 }, STEP);
  assert.ok(length(sub(hemMiddle(cape), far.pelvis)) < 1.5);
});

test('pushing a point out of the body leaves it on the surface', () => {
  const inside = add(pose.chest, [0.01, 0, -0.02]);
  assert.ok(distanceToBody(pushedOut(inside, pose)) > CAPE.thickness - 0.03);
  const outside = add(pose.chest, [0, 0, -1]);
  assert.deepEqual(pushedOut(outside, pose), outside);
});

test('the mesh is a full grid of triangles with a normal and a cloth coordinate per point', () => {
  const indices = capeIndices();
  assert.equal(indices.length, CAPE_INDEX_COUNT);
  assert.ok(indices.every((index) => index < CAPE_VERTICES));
  assert.ok(Array.from({ length: CAPE_VERTICES }, (_, vertex) => capePointOfVertex(vertex)).every((point) => point < CAPE_POINTS));
  const packed = packCape(worn(CALM, 1).positions(), new Float32Array(CAPE_VERTICES * CAPE_VERTEX_FLOATS));
  for (let index = 0; index < CAPE_VERTICES; index++) {
    const normal = packed.subarray(index * CAPE_VERTEX_FLOATS + 3, index * CAPE_VERTEX_FLOATS + 6);
    assert.ok(Math.abs(Math.hypot(normal[0]!, normal[1]!, normal[2]!) - 1) < 1e-4);
  }
  assert.equal(packed[(CAPE_VERTICES - 1) * CAPE_VERTEX_FLOATS + 6], 1);
  assert.equal(packed[(CAPE_VERTICES - 1) * CAPE_VERTEX_FLOATS + 7], 1);
  assert.ok(normalize([packed[3]!, packed[4]!, packed[5]!]).every(Number.isFinite));
});

const figure = parseFigureMesh(new Uint8Array(readFileSync('assets/figure.bin')));

function clearanceFrom(shapes: typeof BODY_CAPSULES, point: Vec3, body: BodyPose): number {
  return Math.min(
    ...shapes.map((capsule) => {
      const from = body[capsule.from];
      const along = sub(body[capsule.to], from);
      const span = dot(along, along);
      const share = span < 1e-9 ? 0 : Math.min(1, Math.max(0, dot(sub(point, from), along) / span));
      return length(sub(point, add(from, scale(along, share)))) - capsule.radius;
    }),
  );
}

test('the shapes the cape collides with cover every vertex of the body mesh', () => {
  const frames = boneDualQuaternions(FIGURE_REST);
  let deepest = 0;
  for (let vertex = 0; vertex < figure.vertexCount; vertex++) {
    const base = vertex * FIGURE_VERTEX_BYTES;
    const influence = { bones: figure.attributes.subarray(base + 4, base + 8), weights: Array.from(figure.attributes.subarray(base + 8, base + 12), (weight) => weight / 255) };
    const skin = skinVertex(frames, influence, [figure.positions[vertex * 3]!, figure.positions[vertex * 3 + 1]!, figure.positions[vertex * 3 + 2]!]);
    deepest = Math.max(deepest, clearanceFrom(BODY_CAPSULES, skin, FIGURE_REST));
  }
  assert.ok(deepest <= 1e-3, `a vertex sticks ${deepest} m out of the collision shapes`);
});

function clothSamples(cape: Cape): Vec3[] {
  const field = cape.positions();
  const at = (vertex: number): Vec3 => {
    const index = capePointOfVertex(vertex);
    return [field[index * 3]!, field[index * 3 + 1]!, field[index * 3 + 2]!];
  };
  const indices = capeIndices();
  const samples: Vec3[] = [];
  for (let corner = CAPE.columns * 6; corner < indices.length; corner += 3) {
    const [a, b, c] = [at(indices[corner]!), at(indices[corner + 1]!), at(indices[corner + 2]!)];
    const middle = (p: Vec3, q: Vec3): Vec3 => scale(add(p, q), 0.5);
    samples.push(a, b, c, middle(a, b), middle(b, c), middle(c, a), scale(add(a, add(b, c)), 1 / 3));
  }
  return samples;
}

function deepestCloth(cape: Cape, body: BodyPose): number {
  return Math.min(...clothSamples(cape).map((sample) => clearanceFrom(UNDER_THE_SKIRT, sample, body)));
}

test('no part of the skirt surface, not only its points, enters the torso or legs of a standing body in any wind', () => {
  const frame = frameOf(pose, 'chest');
  for (const wind of [CALM, scale(frame.forward, -17), scale(frame.forward, 17), scale(frame.right, 12), scale(frame.right, -12)]) {
    const cape = createCape(pose);
    for (let elapsed = 0; elapsed < 4; elapsed += STEP) {
      cape.step(pose, { wind, floor: SPHERE_RADIUS }, STEP);
      assert.ok(deepestCloth(cape, pose) > -1e-3, `wind ${wind} at ${elapsed}s: cloth ${deepestCloth(cape, pose)} m inside the body`);
    }
  }
});

const ABOVE_THE_ANKLES = UNDER_THE_SKIRT.filter((capsule) => !capsule.to.startsWith('toe'));
const ROBE_GIVE = 0.025;

test('walking, jogging and turning never put the torso or legs through the robe', () => {
  const simulation = createSimulation(FLAT);
  const paces = [
    { forward: PACES.walk, turn: 0 },
    { forward: PACES.jog, turn: -2 },
    { forward: PACES.walk, turn: 1.5 },
    { forward: 0, turn: 0 },
  ];
  for (const [index, intent] of paces.entries()) {
    simulation.wind.blowHard(index % 2 === 1);
    for (let step = 0; step < 150; step++) {
      simulation.step(intent, STEP);
      const deepest = Math.min(...clothSamples(simulation.cape).map((sample) => clearanceFrom(ABOVE_THE_ANKLES, sample, simulation.body())));
      assert.ok(deepest > -ROBE_GIVE, `pace ${index} step ${step}: cloth ${deepest} m inside the body`);
    }
  }
});


function afterMoves(script: (frame: number) => { forward: number; turn: number; slide?: boolean; jump?: boolean }, frames: number, check: (simulation: Simulation, frame: number) => void): void {
  const simulation = createSimulation({ under: () => ({ radius: 420 }) }, [0, 0, 1], [1, 0, 0]);
  for (let frame = 0; frame < frames; frame++) {
    simulation.step(script(frame), 1 / 60);
    check(simulation, frame);
  }
}

const SKIRT_MOVES = {
  standing: () => ({ forward: 0, turn: 0 }),
  walking: () => ({ forward: 1, turn: 0 }),
  sprinting: () => ({ forward: 3.3, turn: 0 }),
  'a double jump': (frame: number) => ({ forward: 3.3, turn: 0, jump: frame === 90 || frame === 110 }),
  'a bullet jump': (frame: number) => ({ forward: 3.3, turn: 0, slide: frame > 80 && frame < 100, jump: frame === 95 }),
};

Object.entries(SKIRT_MOVES).forEach(([name, script]) => {
  test(`the skirt never folds up over the waist during ${name}`, () => {
    afterMoves(script, 360, (simulation, frame) => {
      const { centre, up } = waistPlane(simulation.body());
      const points = simulation.cape.positions();
      for (let at = CAPE.columns * 3; at < points.length; at += 3) {
        const lifted = dot(sub([points[at]!, points[at + 1]!, points[at + 2]!], centre), up);
        assert.ok(lifted <= 0.08, `a cloth point is ${lifted} m above the waist at frame ${frame}`);
      }
    });
  });
});

test('the hands hang a coat width clear of the thighs, so the skirt is not pinched between them', () => {
  (['standing', 'walking'] as const).forEach((name) => {
    afterMoves(SKIRT_MOVES[name], 300, (simulation, frame) => {
      if (frame < 120) return;
      const pose = simulation.body();
      (['L', 'R'] as const).forEach((side) => {
        const along = sub(pose[`knee${side}`], pose[`hip${side}`]);
        const share = Math.min(1, Math.max(0, dot(sub(pose[`wrist${side}`], pose[`hip${side}`]), along) / dot(along, along)));
        const gap = length(sub(pose[`wrist${side}`], add(pose[`hip${side}`], scale(along, share))));
        assert.ok(gap > CLOTH.handRoom * 0.8, `wrist ${side} is ${gap} m from the thigh while ${name} at frame ${frame}`);
      });
    });
  });
});

test('arms that are already clear of the coat are left exactly as they were', () => {
  assert.equal(armsClearOfCoat({ ...FIGURE_REST, wristL: [-0.6, 1, 0], wristR: [0.6, 1, 0] }).elbowL, FIGURE_REST.elbowL);
});

test('a closed robe stays in front of the legs at every pace instead of slipping behind them', () => {
  ([1, PACES.jog, PACES.sprint] as const).forEach((forward) => {
    afterMoves(() => ({ forward, turn: 0 }), 240, (simulation, frame) => {
      if (frame < 60) return;
      const pose = simulation.body();
      const { forward: ahead } = waistPlane(pose);
      const points = simulation.cape.positions();
      const front = capePoint(0, CAPE.rows - 1) * 3;
      const hem = dot(sub([points[front]!, points[front + 1]!, points[front + 2]!], pose.pelvis), ahead);
      const feet = Math.min(dot(sub(pose.ankleL, pose.pelvis), ahead), dot(sub(pose.ankleR, pose.pelvis), ahead));
      assert.ok(hem > feet, `at pace ${forward} frame ${frame} the front hem is ${hem} m ahead of the hips, behind both ankles`);
    });
  });
});
